#pragma once
#include "render.hpp"
#include <condition_variable>
#include <optional>
#include <thread>

namespace native_preview {
// One compositor thread with a single latest-wins slot, never a frame backlog.
class SoftwarePreview {
public:
  struct Sample {
    std::shared_ptr<const Edit> edit;
    int frame{},width{},height{};
    Sampling sampling{Sampling::Full};
    uint64_t lensToken{};
    friend bool operator==(const Sample&,const Sample&)=default;
  };
  struct Result {
    Sample sample;
    std::shared_ptr<Bitmap> bitmap;
  };

  void request(HWND receiver,UINT message,Sample sample){
    auto lock=std::lock_guard(mutex);
    if(pending&&pending->sample==sample)return;
    if(!thread.joinable())thread=std::thread([this](){run();});
    pending=Job{receiver,message,std::move(sample)};
    changed.notify_one();
  }
  std::optional<Result> take(){
    auto lock=std::lock_guard(mutex);
    return std::exchange(complete,std::nullopt);
  }
  void finish(){
    {
      auto lock=std::lock_guard(mutex);stopping=true;
      pending.reset();complete.reset();changed.notify_one();
    }
    if(thread.joinable())thread.join();
  }
  ~SoftwarePreview(){finish();}
private:
  struct Job { HWND receiver;UINT message;Sample sample; };
  std::mutex mutex;
  std::condition_variable changed;
  std::optional<Job> pending;
  std::optional<Result> complete;
  std::thread thread;
  bool stopping{};

  void run(){
    PageCache cache;
    std::shared_ptr<Source> source;
    for(;;){
      auto job=[&](){
        auto lock=std::unique_lock(mutex);changed.wait(lock,[&]{return stopping||pending.has_value();});
        return stopping?std::optional<Job>{}:std::exchange(pending,std::nullopt);
      }();
      if(!job)return;
      const auto& edit=*job->sample.edit;
      if(edit.source!=source){cache.reset();source=edit.source;}
      auto bitmap=std::make_shared<Bitmap>(job->sample.width,job->sample.height,PixelFormat32bppARGB);
      try{
        if(bitmap->GetLastStatus()!=Gdiplus::Ok)throw AppError{L"Could not allocate a preview frame."};
        Gdiplus::Graphics graphics(bitmap.get());
        draw_frame(graphics,edit,job->sample.frame,job->sample.width,job->sample.height,cache,job->sample.sampling);
      }catch(...){bitmap.reset();}
      {
        auto lock=std::lock_guard(mutex);
        if(stopping)return;
        if(pending&&pending->sample.edit!=job->sample.edit)continue;
        complete=Result{std::move(job->sample),std::move(bitmap)};
      }
      PostMessageW(job->receiver,job->message,0,0);
    }
  }
};
}
