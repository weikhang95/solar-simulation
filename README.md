# 3D楼栋太阳光照模拟 (Enhanced Edition)

This project is an enhanced version of the original [3d-solar-threejs](https://github.com/IrisPro/3d-solar-threejs) by [IrisPro](https://github.com/IrisPro). A big thank you to the original author for creating a great foundation.

This version has been significantly improved for detailed, real-world architectural analysis.

![Desktop View](.playwright-mcp/final-desktop-view.png)
_Desktop interface showing the condominium model with sunlight simulation._

![Mobile Duration View](.playwright-mcp/improved-duration-mobile-400px.png)
_Sunlight duration analysis (heatmap) on a mobile device._

## Key Features & Improvements

*   **Parametric Building Massing:** Buildings are procedurally generated based on a configuration file (`src/help/massing.js`). This allows for easy modification of the building's dimensions, floor count, and shape.
*   **Sunlight Exposure Analysis:** A powerful new feature to calculate and visualize the duration of sunlight on each face of the building models. This creates a "heatmap" view to easily identify areas with high or low sun exposure.
*   **Georeferenced Simulation:** The simulation is configured for a real-world location in Penang, Malaysia (5°14'55.2"N 100°26'21.9"E), using `suncalc.js` for accurate solar positioning.
*   **Detailed 3D Models:** The building models include details like a podium, two towers, floor lines, and level numbers for better analysis.
*   **Enhanced User Interface:**
    *   **Two Main Modes:** "日照效果" (Lighting Effect) for real-time sun simulation and "日照时长" (Sunlight Duration) for heatmap analysis.
    *   **Interactive Controls:** A date picker, a time slider (6:00 to 19:00), and play/pause functionality.
    *   **Building Focus:** Click on a building to isolate it and get a closer look.
    *   **Solar HUD:** Displays sunrise, solar noon, and sunset times for the selected date.
    *   **Compass:** Shows the orientation of the model.
*   **Improved Camera Controls:** Smoother camera animations and click-to-focus functionality.
*   **Responsive Design:** While the original was mobile-first, this version includes significant improvements for a better experience on both mobile and desktop devices.

## Original Features

*   **Technology Stack:** Vue 3, Three.js, and Vant UI.
*   **Core Solar Calculation:** Uses `suncalc.js` to determine the sun's trajectory.
*   **3D Scene:** Basic Three.js setup with lights, shadows, and orbital controls.

## Project setup

```
yarn install
```

### Compiles and hot-reloads for development

```
yarn serve
```

### Compiles and minifies for production

```
yarn build
```