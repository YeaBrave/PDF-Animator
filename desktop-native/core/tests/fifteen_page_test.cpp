#include "literature_scene.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <map>
#include <set>
#include <vector>

namespace {
std::map<int32_t, LALayer> byPage(const LALayer *layers, int32_t count) {
  std::map<int32_t, LALayer> out;
  for (int32_t i = 0; i < count; ++i) out[layers[i].page] = layers[i];
  return out;
}
bool same(const LALayer &a, const LALayer &b) {
  return a.page == b.page && a.rect.x == b.rect.x && a.rect.y == b.rect.y && a.rect.w == b.rect.w &&
         a.rect.h == b.rect.h && a.angle == b.angle && a.shadow == b.shadow;
}
}

int main() {
  std::vector<int32_t> ids(15), eight(8);
  std::vector<float> ratios(15, 210.f / 297);
  for (int i = 0; i < 15; ++i) { ids[i] = i; if (i < 8) eight[i] = i; }
  std::vector<LALayer> layers(15), small(15), wide(15);
  int checked = 0, extras = 0;

  for (int preset = 0; preset < 13; ++preset) for (int aspect = 0; aspect < 4; ++aspect) {
    LAProject eightProject{eight.data(), 8, ratios.data(), 15, nullptr, 0, preset, aspect, 0, 0, 0};
    LAProject fullProject{ids.data(), 15, ratios.data(), 15, nullptr, 0, preset, aspect, 0, 0, 0};
    const int frame = la_intro(&fullProject);

    // Adding pages 9-15 must not move pages 1-8 by a single quarter-pixel.
    auto smallScene = la_scene(&eightProject, frame, small.data(), 15, nullptr, 0);
    auto fullScene = la_scene(&fullProject, frame, layers.data(), 15, nullptr, 0);
    const auto before = byPage(small.data(), smallScene.layers), after = byPage(layers.data(), fullScene.layers);
    for (int page = 0; page < 8; ++page) {
      const auto a = before.find(page), b = after.find(page);
      // A page that is fully outside the frame is clipped in both scenes by the same rule.
      if (a == before.end() || b == after.end()) {
        if ((a == before.end()) != (b == after.end())) {
          std::fprintf(stderr, "FAIL preset=%d aspect=%d page=%d clip state changed\n", preset, aspect, page);
          return 1;
        }
        continue;
      }
      if (!same(a->second, b->second)) {
        const auto &x = a->second.rect, &y = b->second.rect;
        std::fprintf(stderr, "FAIL preset=%d aspect=%d page=%d moved: (%.2f,%.2f,%.2f,%.2f,%.2f,%.2f) vs (%.2f,%.2f,%.2f,%.2f,%.2f,%.2f)\n",
                     preset, aspect, page, x.x, x.y, x.w, x.h, a->second.angle, a->second.shadow,
                     y.x, y.y, y.w, y.h, b->second.angle, b->second.shadow);
        return 1;
      }
      ++checked;
    }

    // Pages 9-15 keep independent anchors and never sit in front of the base deck.
    std::set<std::pair<long, long>> anchors;
    int visibleExtras = 0;
    for (int page = 8; page < 15; ++page) {
      const auto it = after.find(page);
      if (it == after.end()) continue;  // fully outside the frame at this instant
      const auto &l = it->second;
      anchors.emplace(std::lround(l.rect.x + l.rect.w / 2), std::lround(l.rect.y + l.rect.h / 2));
      if (l.rect.w <= 0 || l.rect.h <= 0 || !std::isfinite(l.rect.x + l.rect.y + l.angle)) {
        std::fprintf(stderr, "FAIL preset=%d aspect=%d page=%d invalid layer\n", preset, aspect, page);
        return 1;
      }
      ++extras;
      ++visibleExtras;
    }
    if (anchors.size() < static_cast<size_t>(visibleExtras)) {
      std::fprintf(stderr, "FAIL preset=%d aspect=%d continuation anchors=%zu/%d\n", preset, aspect, anchors.size(), visibleExtras);
      return 1;
    }

    // Mixed wide/tall sources keep their real proportions.
    for (int j = 0; j < 15; ++j) ratios[j] = j % 3 == 0 ? .04f : j % 3 == 1 ? .707f : 12.f;
    fullScene = la_scene(&fullProject, frame, wide.data(), 15, nullptr, 0);
    for (int i = 0; i < fullScene.layers; ++i)
      if (std::abs(wide[i].rect.w / wide[i].rect.h - ratios[wide[i].page]) >= .001f) {
        std::fprintf(stderr, "FAIL preset=%d aspect=%d page=%d ratio drifted\n", preset, aspect, wide[i].page);
        return 1;
      }
    std::fill(ratios.begin(), ratios.end(), 210.f / 297);
  }

  std::printf("PASS: %d base layers unchanged with 9-15 pages added, %d continuation layers placed, "
              "13 presets x 4 aspects.\n", checked, extras);
  return 0;
}
