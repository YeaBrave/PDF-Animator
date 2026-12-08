#pragma once
#include "version.hpp"
#include <array>
#include <charconv>
#include <compare>
#include <map>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

namespace app_update {
inline constexpr auto version=PDF_ANIMATOR_VERSION_STRING;
inline constexpr auto releasePage="https://github.com/YeaBrave/PDF-Animator/releases/latest";
struct Version {
 std::array<unsigned,3> parts{};
 auto operator<=>(const Version&) const=default;
 static Version parse(std::string_view s){
  if(s.starts_with('v'))s.remove_prefix(1);Version out;
  for(size_t i=0;i<3;i++){
   auto dot=s.find('.');auto field=s.substr(0,dot);
   if(field.empty()||field.size()>6||(field.size()>1&&field.front()=='0'))throw std::runtime_error("version");
   const auto r=std::from_chars(field.data(),field.data()+field.size(),out.parts[i]);
   if(r.ec!=std::errc{}||r.ptr!=field.data()+field.size())throw std::runtime_error("version");
   if(i<2){if(dot==s.npos)throw std::runtime_error("version");s.remove_prefix(dot+1);}else if(dot!=s.npos)throw std::runtime_error("version");
  }
  return out;
 }
};
struct Json {
 enum Kind{Null,Boolean,Number,String,Object,Array} kind{Null};bool boolean{};std::string string;
 std::map<std::string,Json> object;std::vector<Json> array;
 const Json* get(std::string_view key)const{auto i=object.find(std::string(key));return i==object.end()?nullptr:&i->second;}
 std::string text()const{return kind==String?string:std::string();}
};
class Parser {
 std::string_view input;size_t pos{},nodes{};
 [[noreturn]]void bad()const{throw std::runtime_error("release JSON");}
 char peek()const{return pos<input.size()?input[pos]:'\0';}
 void space(){while(peek()==' '||peek()=='\r'||peek()=='\n'||peek()=='\t')pos++;}
 void expect(char c){if(peek()!=c)bad();pos++;}
 unsigned hex4(){unsigned v=0;for(int i=0;i<4;i++){char c=peek();pos++;if(c>='0'&&c<='9')v=v*16+c-'0';else if(c>='a'&&c<='f')v=v*16+c-'a'+10;else if(c>='A'&&c<='F')v=v*16+c-'A'+10;else bad();}return v;}
 static void utf8(std::string& s,unsigned v){if(v<128)s+=char(v);else if(v<2048){s+=char(192|(v>>6));s+=char(128|(v&63));}else if(v<65536){s+=char(224|(v>>12));s+=char(128|((v>>6)&63));s+=char(128|(v&63));}else{s+=char(240|(v>>18));s+=char(128|((v>>12)&63));s+=char(128|((v>>6)&63));s+=char(128|(v&63));}}
 std::string text(){expect('"');std::string s;for(;;){unsigned char c=peek();if(c=='"'){pos++;return s;}if(c<32)bad();pos++;if(c!='\\'){s+=char(c);continue;}char e=peek();pos++;switch(e){case '"':case '\\':case '/':s+=e;break;case 'b':s+='\b';break;case 'f':s+='\f';break;case 'n':s+='\n';break;case 'r':s+='\r';break;case 't':s+='\t';break;case 'u':{auto v=hex4();if(v>=0xd800&&v<=0xdbff){expect('\\');expect('u');auto low=hex4();if(low<0xdc00||low>0xdfff)bad();v=0x10000+((v-0xd800)<<10)+(low-0xdc00);}else if(v>=0xdc00&&v<=0xdfff)bad();utf8(s,v);break;}default:bad();}}}
 Json value(unsigned depth){
  if(depth>32||++nodes>16384)bad();space();Json out;
  if(peek()=='{'){out.kind=Json::Object;pos++;space();if(peek()=='}'){pos++;return out;}for(;;){auto key=text();space();expect(':');if(!out.object.emplace(key,value(depth+1)).second)bad();space();if(peek()=='}'){pos++;return out;}expect(',');space();}}
  if(peek()=='['){out.kind=Json::Array;pos++;space();if(peek()==']'){pos++;return out;}for(;;){out.array.push_back(value(depth+1));space();if(peek()==']'){pos++;return out;}expect(',');space();}}
  if(peek()=='"'){out.kind=Json::String;out.string=text();return out;}
  for(auto word:{std::string_view("true"),std::string_view("false"),std::string_view("null")})if(input.substr(pos,word.size())==word){pos+=word.size();out.kind=word=="null"?Json::Null:Json::Boolean;out.boolean=word=="true";return out;}
  const size_t begin=pos;if(peek()=='-')pos++;if(peek()=='0')pos++;else{if(peek()<'1'||peek()>'9')bad();do{pos++;}while(peek()>='0'&&peek()<='9');}if(peek()=='.'){pos++;if(peek()<'0'||peek()>'9')bad();while(peek()>='0'&&peek()<='9')pos++;}if(peek()=='e'||peek()=='E'){pos++;if(peek()=='+'||peek()=='-')pos++;if(peek()<'0'||peek()>'9')bad();while(peek()>='0'&&peek()<='9')pos++;}if(pos==begin)bad();out.kind=Json::Number;return out;
 }
public:
 explicit Parser(std::string_view s):input(s){if(s.empty()||s.size()>1024*1024)bad();}
 Json parse(){auto out=value(0);space();if(pos!=input.size())bad();return out;}
};
enum class Status{Current,Available,Unavailable};
struct Result{Status status{Status::Unavailable};std::string latest,url;};
inline Result inspect(std::string_view bytes,std::string_view current=version){
 try{
  auto root=Parser(bytes).parse();const auto draft=root.get("draft"),pre=root.get("prerelease"),tag=root.get("tag_name"),assets=root.get("assets");
  if(root.kind!=Json::Object||!draft||draft->kind!=Json::Boolean||draft->boolean||!pre||pre->kind!=Json::Boolean||pre->boolean||!tag||tag->kind!=Json::String)return {};
  const auto newer=Version::parse(tag->string);if(newer<=Version::parse(current))return {Status::Current,tag->string,{}};
  if(!assets||assets->kind!=Json::Array)return {};
  const std::string prefix="https://github.com/YeaBrave/PDF-Animator/releases/download/"+tag->string+"/";
  for(const auto& asset:assets->array){const auto name=asset.get("name"),url=asset.get("browser_download_url"),state=asset.get("state");
   if(name&&url&&name->text()=="PDF-Animator-Windows-x64-Setup.exe"&&url->text()==prefix+name->text()&&(!state||state->text()=="uploaded"))return {Status::Available,tag->string,url->string};
  }
 }catch(...){}
 return {};
}
inline bool allowed_redirect(std::string_view url){
 constexpr std::string_view prefix="https://github.com/YeaBrave/PDF-Animator/releases/";
 if(!url.starts_with(prefix))return false;const auto tail=url.substr(prefix.size());if(tail=="latest")return true;
 if(!tail.starts_with("tag/"))return false;try{Version::parse(tail.substr(4));return true;}catch(...){return false;}
}
inline Result inspect_redirect(std::string_view url,std::string_view current=version){
 constexpr std::string_view prefix="https://github.com/YeaBrave/PDF-Animator/releases/tag/";
 try{
  if(!url.starts_with(prefix))return {};
  const auto tag=url.substr(prefix.size());const auto latest=Version::parse(tag);
  if(latest<=Version::parse(current))return {Status::Current,std::string(tag),{}};
  return {Status::Available,std::string(tag),"https://github.com/YeaBrave/PDF-Animator/releases/download/"+std::string(tag)+"/PDF-Animator-Windows-x64-Setup.exe"};
 }catch(...){return {};}
}
}
#ifdef _WIN32
#include <windows.h>
#include <winhttp.h>
#include <atomic>
#include <mutex>
#include <thread>
#include <condition_variable>
#include <chrono>
namespace app_update {
class Client {
 std::thread job;std::mutex lock;HINTERNET active{};std::atomic_bool cancelled{false},expired{false},busy{false};
 struct Handle{HINTERNET value{};~Handle(){if(value)WinHttpCloseHandle(value);}operator HINTERNET()const{return value;}};
 struct Reply{DWORD status{};std::string body,location;};
 void abort_request(){std::lock_guard guard(lock);if(active){WinHttpCloseHandle(active);active=nullptr;}}
 Reply request(HINTERNET connection,const std::wstring& path,const wchar_t* method){
  if(cancelled||expired)throw std::runtime_error("cancelled");
  auto h=WinHttpOpenRequest(connection,method,path.c_str(),nullptr,WINHTTP_NO_REFERER,WINHTTP_DEFAULT_ACCEPT_TYPES,WINHTTP_FLAG_SECURE);if(!h)throw std::runtime_error("request");
  {std::lock_guard guard(lock);if(cancelled||expired){WinHttpCloseHandle(h);throw std::runtime_error("cancelled");}active=h;}
  const auto finish=[&](){std::lock_guard guard(lock);if(active==h){WinHttpCloseHandle(h);active=nullptr;}};
  try{
   DWORD policy=WINHTTP_OPTION_REDIRECT_POLICY_NEVER;WinHttpSetOption(h,WINHTTP_OPTION_REDIRECT_POLICY,&policy,sizeof(policy));
   if(!WinHttpSendRequest(h,L"Accept: application/vnd.github+json\r\nX-GitHub-Api-Version: 2022-11-28\r\n",DWORD(-1),nullptr,0,0,0)||!WinHttpReceiveResponse(h,nullptr))throw std::runtime_error("network");
   Reply out;DWORD n=sizeof(out.status);if(!WinHttpQueryHeaders(h,WINHTTP_QUERY_STATUS_CODE|WINHTTP_QUERY_FLAG_NUMBER,nullptr,&out.status,&n,nullptr))throw std::runtime_error("status");
   DWORD size{};WinHttpQueryHeaders(h,WINHTTP_QUERY_LOCATION,nullptr,nullptr,&size,nullptr);
   if(size&&size<16384){std::vector<wchar_t> value(size/sizeof(wchar_t)+1);if(WinHttpQueryHeaders(h,WINHTTP_QUERY_LOCATION,nullptr,value.data(),&size,nullptr))for(auto c:value){if(!c)break;if(c>127)throw std::runtime_error("redirect");out.location+=char(c);}}
   if(!wcscmp(method,L"GET")&&out.status==200){std::array<char,16384> chunk;DWORD got{};while(!cancelled&&!expired){if(!WinHttpReadData(h,chunk.data(),DWORD(chunk.size()),&got))throw std::runtime_error("read");if(!got)break;if(out.body.size()+got>1024*1024)throw std::runtime_error("size");out.body.append(chunk.data(),got);}}
   if(cancelled||expired)throw std::runtime_error("cancelled");finish();return out;
  }catch(...){finish();throw;}
 }
 Result fetch(){
  Handle session{WinHttpOpen(L"PDF-Animator/" PDF_ANIMATOR_VERSION_WIDE,WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,WINHTTP_NO_PROXY_NAME,WINHTTP_NO_PROXY_BYPASS,0)};
  if(!session.value)session.value=WinHttpOpen(L"PDF-Animator/" PDF_ANIMATOR_VERSION_WIDE,WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,WINHTTP_NO_PROXY_NAME,WINHTTP_NO_PROXY_BYPASS,0);
  if(!session.value)throw std::runtime_error("session");WinHttpSetTimeouts(session,1500,2000,2000,2500);
  try{Handle api{WinHttpConnect(session,L"api.github.com",INTERNET_DEFAULT_HTTPS_PORT,0)};if(api.value){const auto response=request(api,L"/repos/YeaBrave/PDF-Animator/releases/latest",L"GET");if(response.status==200){auto result=inspect(response.body);if(result.status!=Status::Unavailable)return result;}}}catch(...){}
  // The stable-release redirect is also usable when the shared unauthenticated API quota is exhausted.
  Handle site{WinHttpConnect(session,L"github.com",INTERNET_DEFAULT_HTTPS_PORT,0)};if(!site.value)throw std::runtime_error("connect");std::string url=releasePage;
  for(int hop=0;hop<=3;hop++){
   if(!allowed_redirect(url))return {};
   auto selected=inspect_redirect(url);if(selected.status!=Status::Unavailable)return selected;
   const std::string prefix="https://github.com";const auto tail=url.substr(prefix.size());const std::wstring path(tail.begin(),tail.end());const auto response=request(site,path,L"HEAD");
   if(response.status!=301&&response.status!=302&&response.status!=303&&response.status!=307&&response.status!=308)return {};
   auto next=response.location;if(next.starts_with('/'))next=prefix+next;if(!allowed_redirect(next)||next==url)return {};url=std::move(next);
  }
  return {};
 }
public:
 ~Client(){stop();}
 bool running()const{return busy;}
 template<class Completion>bool start(Completion complete){
  if(busy.exchange(true))return false;if(job.joinable())job.join();cancelled=false;expired=false;
  try{job=std::thread([this,complete]{
   Result result;
   try{
    std::mutex timerLock;std::condition_variable signal;bool done=false;
    std::thread timer([&]{std::unique_lock guard(timerLock);if(!signal.wait_for(guard,std::chrono::seconds(8),[&]{return done;})){expired=true;abort_request();}});
    try{result=fetch();}catch(...){}
    {std::lock_guard guard(timerLock);done=true;}signal.notify_one();timer.join();
   }catch(...){}
   busy=false;if(!cancelled)try{complete(std::move(result));}catch(...){}
  });return true;}catch(...){busy=false;return false;}
 }
 void stop(){cancelled=true;abort_request();if(job.joinable())job.join();busy=false;}
};
}
#endif
