# 3D Condominium Solar Simulation Plan (Lean MVP)

## Project Overview
Create a comprehensive 3D simulation for analyzing sunlight exposure on a condominium project at coordinates **5°14'55.2"N 100°26'21.9"E** (Penang, Malaysia). The goal is to visualize how sunlight affects the building throughout the day and across the entire year, similar to SunCalc.org functionality but with detailed 3D building modeling.

## Current State Analysis
Your existing project already has:
- ✅ Vue 3 + Three.js + Vant UI foundation
- ✅ Sun calculation system with SunCalc.js (Penang coords, MYT UTC+8)
- ✅ Shadow casting/receiving setup (directional light, 4096 shadow map)
- ✅ Daily time progression with play/pause (6:00–19:00, 1-min steps) and time markers
- ✅ Orbital controls and basic 3D navigation + compass UI
- ✅ Sun path arc for the selected date (3D Line) and a solar HUD (sunrise / solar noon / sunset)
- ✅ Date picker (Gregorian) to jump to any day
- ✅ Config-driven base map on a ground plane with north rotation, brightness control, and real-site raster (`public/map.jpg` via `siteConfig`)
- ✅ Building massing upgraded: podium + two rounded-L towers, edges, and click-to-focus with camera tween
- ✅ Optional GLB model loader wired (not currently used by default)

Gaps and items to add next:
- ❌ Full-year simulation and seasonal variation (beyond per-day path)
- ❌ Multi-scale time modes (daily/weekly/monthly/yearly)
- ❌ Surface exposure/heatmap mapping and per-surface analytics (duration tab is a placeholder)
- ❌ Neighboring context models; refine site georeferencing and scale validation
- ❌ Map sourcing workflow (finalize orthophoto export/cropping; document meters-per-pixel)

## Lean Enhancement Plan (MVP-first)

Focus: minimum complexity to meet requirements — accurate sun simulation on a real site base, simple UI, and basic exposure.

- Georeference & real map base (static): align north, set scale/origin; static orthophoto in place via `siteConfig` (done; validate scale).
- Date/time controls: date picker delivered; daily slider currently 6:00–19:00 with play/pause (keep or adjust to 8:00–16:00 if preferred).
- Sun path & HUD: daily sun path arc + sunrise/noon/sunset displayed (done).
- Massing from PDF: parametric podium + L-shape towers implemented; refine dimensions/orientation from ViResidence PDF.
- Duration view MVP: implement coarse sampling (e.g., every 10 min) across the selected date; color meshes into 5–6 buckets.

Note: Detailed Phases below are backlog candidates. MVP delivers the above first.

## Enhancement Plan

### Phase 1: Core Solar System Enhancements

#### 1.1 Extended Time Simulation
- **Full year simulation**: Expand beyond daily 8-16h to full 365-day cycles
- **Seasonal variations**: Implement different solar paths for each season
- **Multiple time scales**: Daily, weekly, monthly, and yearly animation modes

#### 1.2 Sun Positioning Accuracy
- **Validation against SunCalc.org**: Ensure calculations match reference site
- **Sun path visualization**: Add visible sun trajectory arc in 3D space (done)
- **Solar data display**: Show real-time elevation, azimuth, and solar time (HUD basics done: sunrise/noon/sunset)
- **Key solar events**: Mark sunrise, solar noon, sunset times (done)

#### 1.3 Georeferencing & Base Map
- **North alignment**: Ensure scene/building orientation matches geographic north so azimuths are correct (done; configurable).
- **Scale & origin**: Define scene scale in meters and set a consistent origin near the site (done; validate numbers).
- **Real map backdrop (static)**: Georeferenced orthophoto on ground with brightness/tone controls (done; `siteConfig.ground`).
- **Optional tiled basemap**: Add a raster tile composite (Mapbox/OSM/MapTiler) onto a plane, with correct meters-per-pixel at latitude.

### Phase 2: Building Model Enhancement

#### 2.1 Detailed Condominium Modeling
- **Accurate building geometry**: Parametric podium + rounded‑L towers in place; refine to match project dimensions
- **Facade details**: Add balconies, window recesses, and architectural features
- **Building orientation**: Implement precise compass-based positioning (absolute yaw via `siteConfig.massing.rotationDeg`)
- **Neighboring context**: Add surrounding buildings for realistic shadow casting

#### 2.2 Shadow Analysis Features
- **Surface exposure mapping**: Color-code building surfaces by sunlight hours
- **Interactive facade analysis**: Click any surface to see daily/yearly exposure data
- **Shadow duration tracking**: Track how long each area stays in shadow
- **Inter-tower shadow analysis**: Analyze shadows between the two towers

### Phase 3: Advanced Visualization & Analytics

#### 3.1 Shadow Visualization
- **Ground shadow projection**: Show moving shadows on ground plane with time markers
- **Building surface illumination**: Real-time intensity mapping on facades
- **Shadow volume rendering**: 3D visualization of shadow masses
- **Seasonal comparison**: Side-by-side winter vs summer solstice views

#### 3.2 Analysis Tools
- **Heatmap generation**: Create exposure heatmaps for any time period
- **Shadow measurements**: Tools to measure shadow lengths and areas
- **Critical analysis periods**: Focus on key times (morning light, afternoon shadows)
- **Unit-specific analysis**: Zoom into individual apartment exposures

### Phase 4: User Experience & Controls

#### 4.1 Interactive Timeline Controls
- **Play/pause/speed controls**: Smooth animation with variable speeds
- **Time scrubbing**: Drag to any time/date instantly
- **Preset jumps**: Quick access to solstices, equinoxes, key times
- **Bookmark system**: Save and recall interesting solar conditions

#### 4.2 Enhanced UI/UX
- **Mobile optimization**: Touch-friendly controls for mobile devices
- **Preset viewpoints**: Camera positions for optimal analysis views
- **Screenshot/video capture**: Export analysis for presentations
- **Performance optimization**: Smooth real-time rendering

### Phase 5: Technical Improvements

#### 5.1 Rendering Enhancements
- **High-resolution shadow maps**: Increase shadow detail for analysis
- **Material accuracy**: Implement realistic building material light interaction
- **Environmental factors**: Add atmospheric effects and weather conditions
- **Performance optimization**: Level-of-detail for complex geometry

#### 5.2 Data Export & Reporting
- **Shadow analysis reports**: Generate detailed exposure reports
- **Data visualization**: Charts showing daily/seasonal light patterns
- **Comparison tools**: Before/after analysis for design iterations
- **Integration capabilities**: Export data for other analysis tools

## Implementation Priority (Simplified)

### Anti-Over-Engineering Guidelines
> **80/20 Rule**: Deliver 80% of the value with 20% of the complexity
> **Manual First**: Start with manual inputs before automation
> **Working Prototype**: Prioritize functional demo over perfect implementation
> **Incremental**: Build in small, testable increments

### High Priority (Next Sprints)
1. **Building Configuration (refine)**:
   - Verify north alignment against PDF bearings; lock `siteConfig.ground.northRotationDeg`
   - Input final podium/tower dimensions/offsets into `MASSING_CONFIG`; verify gaps and anchor logic
   - Add coarse neighboring context blocks for realistic inter‑tower/site shadows

2. **Time & Date**:
   - Date picker already in place; add preset jumps (solstices/equinoxes)
   - Consider exposing 8–16 or 6–19 as a setting in `siteConfig`

3. **Duration View MVP**:
   - Implement coarse sampling (e.g., 10‑min steps) over the selected date
   - Accumulate per‑mesh sun exposure in `userData` and map to 5–6 color buckets
   - Wire the “日照时长” tab to toggle the accumulated coloring

### Medium Priority
1. Enhance building model and add neighboring context
2. Interactive facade analysis (click to inspect daily/yearly exposure)
3. Advanced shadow visualization (ground markers, shadow volume, seasonal compare)
4. Measurement tools (shadow length, sun access hours)

### Low Priority
1. Advanced UI/UX improvements and presets/bookmarks
2. Export/reporting pipelines and data visualization
3. Performance/LOD for large scenes
4. Atmospheric/weather effects

## Technical Considerations

### Libraries & Dependencies
- Continue using SunCalc.js for astronomical calculations
- Leverage Three.js built-in shadow mapping
- Consider adding dat.GUI for development controls
- Implement custom shaders for heatmap visualization (Phase 3)

### Current Technical Debt
- ~~Legacy solar terms: Remove unused solar term constants and code paths~~ (done; constants removed)
- **Shadow Camera Optimization**: Current settings may be too large for building scale
- **SunCalc Validation**: Add validation checks against SunCalc.org
- **Mobile Performance**: Add performance monitoring for Malaysia's typical mobile hardware

### Georeferencing & Real Map
- Use geographic north for scene orientation; verify camera/controls respect this.
- Prefer a single static raster (from PDF or orthophoto) sized in meters for MVP; compute meters-per-pixel at ~5.25° latitude.
- Defer tiled basemaps and map engines to backlog.

### Performance Targets
- Maintain 60fps during real-time animation
- Support both desktop and mobile devices
- Optimize for Malaysia's typical mobile hardware
- Progressive loading for complex geometry

### Data Requirements
- ViResidence reference PDF: `ViResidence @ Savantia Valley - 0925.pdf` (site plan, footprints, heights)
- Optional: single orthophoto if using imagery instead of PDF raster for ground
- Neighboring context (rough extrusions) — backlog

### Reference Integration (ViResidence PDF)
**RECOMMENDED APPROACH - Manual Configuration:**
- Manual measurement and input of building dimensions from PDF
- Create simple JSON config for building parameters:
  ```json
  {
    "podium": { "floors": 9, "footprint": {"x": 120, "z": 70} },
    "towers": [
      { "floors": 28, "footprint": {"x": 28, "z": 22}, "offset": {"x": -35, "z": 0} },
      { "floors": 28, "footprint": {"x": 26, "z": 20}, "offset": {"x": 35, "z": 0} }
    ]
  }
  ```
- Simple texture replacement for ground plane (manual rasterization)
- Basic rotation control for north alignment

**AVOID (Over-Engineering):**
- ❌ Automated PDF parsing and extraction
- ❌ Complex GIS georeferencing systems
- ❌ Vector tracing automation

## Success Metrics
1. **Accuracy**: Shadow positions match real-world observations
2. **Usability**: Intuitive controls for non-technical users
3. **Performance**: Smooth animation on target devices (60fps mobile)
4. **Insights**: Clear visualization of sunlight exposure patterns
5. **Flexibility**: Easy to modify for different building designs
6. **Development Speed**: Working prototype delivered quickly
7. **Maintainability**: Simple, readable codebase without over-engineering

## Next Steps
1. Review `ViResidence @ Savantia Valley - 0925.pdf`; confirm north bearing and scale; enter final podium/tower parameters
2. Validate base‑map scale (meters‑per‑pixel at latitude) and document workflow for `public/map.jpg`
3. Add preset date jumps (solstices/equinoxes) and optional 8–16 vs 6–19 toggle
4. Implement exposure accumulation for “日照时长” tab; display via mesh color buckets (vertex colors or simple shader)
5. Add neighboring context massing; verify inter‑tower/site shadow behavior
6. Add a lightweight SunCalc cross‑check utility for spot validation in dev tools

---

*This plan focuses on creating a powerful yet user-friendly tool for understanding sunlight exposure in your condominium project, helping with both design decisions and sales presentations.*
