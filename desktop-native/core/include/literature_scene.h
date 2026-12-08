#ifndef LITERATURE_SCENE_H
#define LITERATURE_SCENE_H
#include <stdint.h>
#define LA_SCENE_API_VERSION 4
#ifdef __cplusplus
extern "C" {
#endif
/* Indices are zero-based. Rectangles use top-left origin, +x right and +y down. */
typedef struct { float x,y,w,h; } LARect;
enum { LA_HIGHLIGHT=0, LA_UNDERLINE=1, LA_BOX=2, LA_ARROW=3, LA_TEXT=4, LA_SPOTLIGHT=5, LA_NUMBER=6 };
typedef struct {
  int32_t page, start, lift, hold, kind;
  LARect rect;
  /* RRGGBBAA; opacity 0..1. kind: LA_HIGHLIGHT through LA_NUMBER. thickness: per mille of page height. */
  uint32_t color;
  float opacity, thickness;
} LAMark;
typedef struct {
  const int32_t *pages;
  int32_t page_count;
  const float *ratios;
  int32_t ratio_count;
  const LAMark *marks;
  int32_t mark_count, preset, aspect, uhd;
  /* Exported 60 fps frames; zero preserves the preset duration. */
  int32_t intro_frames, outro_frames;
  /* 1 = place the camera on the mark at once instead of lifting into it. */
  int32_t focus_cut;
} LAProject;
typedef struct { int32_t page; LARect rect; float angle, shadow; } LALayer;
typedef struct { int32_t page; LARect rect; uint32_t color; float opacity; int32_t kind; int32_t source_index; float progress; float presentation; } LAPaint;
typedef struct { int32_t layers, marks; } LAScene;
void la_frame_size(int32_t aspect,int32_t uhd,int32_t *width,int32_t *height);
const char *la_preset_name(int32_t preset);
const char *la_preset_name_en(int32_t preset);
int32_t la_duration(const LAProject *project);
int32_t la_intro(const LAProject *project);
int32_t la_mark_start(const LAProject *project,int32_t index);
LAScene la_scene(const LAProject *project,int32_t frame,LALayer *layers,int32_t layer_capacity,LAPaint *marks,int32_t mark_capacity);
/* Normalized viewport coordinates of the active annotation's region; returns 0 if offscreen/inactive. */
int32_t la_marker_bounds(const LAProject *project,int32_t frame,int32_t markIndex,LARect *output);
#ifdef __cplusplus
}
#endif
#endif
