#pragma once
#include <windows.h>
#include <objidl.h>
#include <gdiplus.h>
#include "literature_scene.h"
#include <algorithm>
#include <atomic>
#include <cstdint>
#include <filesystem>
#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <span>
#include <string>
#include <vector>

namespace fs = std::filesystem;
using Gdiplus::Bitmap;
struct AppError { std::wstring text; };
fs::path install_directory();
void initialize_font_resources();

struct Source {
  std::vector<fs::path> files;
  std::vector<float> ratios;
  struct Page { fs::path file; int local; enum Kind{Image,PDF,SVG} kind; std::shared_ptr<void> doc; };
  std::vector<Page> items;
  void append(std::vector<fs::path> paths);
  explicit Source(std::vector<fs::path> paths);
  std::unique_ptr<Bitmap> raster(int page, int width) const;
};

struct MarkExtra {
  std::wstring text;
  int number{1}; float x1{},y1{},x2{},y2{},weight{3}; float fontScale{1},strokeWidth{},feather{12};uint32_t strokeColor{0xffffffff};
  bool operator==(const MarkExtra&) const=default;
};
struct Edit {
  std::shared_ptr<Source> source;
  std::vector<int32_t> pages;
  std::vector<int32_t> removedPages;
  std::vector<LAMark> marks;
  std::vector<MarkExtra> extra; int nextNumber{1};
  int32_t preset{}, aspect{}, uhd{}, background{2},introFrames{},outroFrames{};
  bool instantFocus{};
  LAProject scene() const {
    return {pages.data(),int32_t(pages.size()),source->ratios.data(),int32_t(source->ratios.size()),
        marks.data(),int32_t(marks.size()),preset,aspect,uhd,introFrames,outroFrames,instantFocus?1:0};
  }
};

struct VeilImage{int w{},h{};uint64_t revision{};std::vector<uint32_t> pixels;};
struct FilmVeil{const VeilImage* image{};LALayer sheet{};uint32_t color{};float strength{};};
struct PageCache {
  std::unique_ptr<VeilImage> veil;
  std::map<int,std::unique_ptr<Bitmap>> images;
  Bitmap& get(const Source&,int page,int width);
  Bitmap& painted(const Source&,int page,int width,std::span<const LAPaint>,uint64_t* revision=nullptr,std::span<const MarkExtra> metadata={});
  void reset(){images.clear();marked.clear();current=nullptr;}
private:
  struct MarkedPage {
    uint64_t revision{};
    std::vector<LAPaint> marks;
    std::vector<MarkExtra> extra;
    std::unique_ptr<Bitmap> image;
  };
  std::map<int,MarkedPage> marked;
  uint64_t sequence{};
  const Source* current{};
};
FilmVeil film_veil(PageCache&,std::span<const LALayer>,std::span<const LAPaint>,std::span<const MarkExtra>,std::span<const LAMark>);
void paint_film_veil(Gdiplus::Graphics&,LARect film,const FilmVeil&);
LARect text_ink_bounds(LARect,const MarkExtra&,float ratio);
std::unique_ptr<Bitmap> paint_page(Bitmap&,std::span<const LAPaint>,std::span<const MarkExtra> metadata={});
enum class Sampling { Full, Interactive };
void draw_frame(Gdiplus::Graphics&,const Edit&,int frame,int width,int height,PageCache&,Sampling sampling=Sampling::Full);
std::wstring export_movie(const Edit&,const fs::path&,std::atomic_bool&,const std::function<void(int)>&);
