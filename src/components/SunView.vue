<script setup>
import * as THREE from 'three'
import { ref, computed, watch, onMounted, onUnmounted, shallowRef, markRaw, reactive } from 'vue'
import { basicThree } from '../core/basicThree'
import { useSun } from '../hooks/sun'
import { tweenCamera } from '@/help/animate'
import dayjs from 'dayjs'
import * as SunCalc from '@/help/suncalc.js'
import { siteConfig } from '@/help/siteConfig'
import { computeDailyExposureForMassing, applyExposureColors, restoreOriginalColors, getExposureCache } from '@/help/exposure'

let threeObj = null
let removeMouseDown = null
let removeMouseMove = null
let removeMouseUp = null
const massingCenter = new THREE.Vector3()
let hasMassingCenter = false

const pauseToast = reactive({ visible: false, text: '' })
let pauseToastTimer = null

const showPauseToast = (message) => {
  pauseToast.text = message
  pauseToast.visible = true
  if (pauseToastTimer) clearTimeout(pauseToastTimer)
  pauseToastTimer = setTimeout(() => {
    pauseToast.visible = false
    pauseToastTimer = null
  }, 1600)
}
onMounted(() => {
  threeObj = new basicThree()
  threeObj.initModel()
  initSun()
  // default to today
  setDate(selectedDate.value)
  rebuildSunPath()

  initClick()
})

onUnmounted(() => {
  // stop sun animation and clean tweens in render loop
  stop()
  // remove document listeners
  if (removeMouseDown) removeMouseDown()
  if (removeMouseMove) removeMouseMove()
  if (removeMouseUp) removeMouseUp()
  // remove sun path
  if (sunPath.value && threeObj) {
    threeObj.scene.remove(sunPath.value)
    sunPath.value.geometry?.dispose()
    sunPath.value.material?.dispose()
    sunPath.value = null
  }
  // dispose three scene
  if (threeObj && typeof threeObj.dispose === 'function') {
    threeObj.dispose()
    threeObj = null
  }
  if (pauseToastTimer) {
    clearTimeout(pauseToastTimer)
    pauseToastTimer = null
  }
})

const {
  initSun,
  setDate,
  sunlightPosition,
  sunAltitude,
  progress,
  run,
  stop,
  timeInfo,
  isRunning,
  solarTimes,
  validateWithSunCalcOrg,
} = useSun()
const showDatePicker = ref(false)
const selectedDate = ref(new Date())
// Force calendar re-render on open so it scrolls to the selected date
const calendarKey = ref(0)
// Provide a local-midnight Date for the calendar UI to avoid TZ shifts
const calendarDefaultDate = computed(() => {
  const d = selectedDate.value
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
})

watch(showDatePicker, (vis) => {
  if (vis) {
    // Re-key calendar to open at the selected date
    calendarKey.value++
    // Pause 3D rendering and sun animation while overlay is open to avoid UI jank
    if (threeObj && typeof threeObj.pauseRendering === 'function') threeObj.pauseRendering()
    stop()
    showPauseToast('太阳动画已暂停')
  } else {
    // Resume rendering after overlay closes; only auto-run sun animation in effect mode
    if (threeObj && typeof threeObj.resumeRendering === 'function') threeObj.resumeRendering()
    if (isEffect.value) {
      run()
      showPauseToast('太阳动画继续播放')
    }
  }
})

// Time markers for slider
const timeMarkers = computed(() => {
  const markers = []
  for (let hour = 6; hour <= 19; hour += 4) {
    markers.push({ time: `${hour}:00` })
  }
  return markers
})

// Get time context (morning, noon, afternoon, etc.)
const getTimeContext = () => {
  const currentHour = parseInt(timeInfo.curHour)
  if (currentHour >= 6 && currentHour < 9) return 'Early Morning'
  if (currentHour >= 9 && currentHour < 11) return 'Morning'
  if (currentHour >= 11 && currentHour < 14) return 'Midday'
  if (currentHour >= 14 && currentHour < 17) return 'Afternoon'
  if (currentHour >= 17 && currentHour <= 19) return 'Evening'
  return ''
}

const isShowSingle = ref(false)

// Keep sun light pointing at the building center and control lighting based on sun altitude
watch([sunlightPosition, sunAltitude], ([newPosition, altitude]) => {
  if (!threeObj || !threeObj.sunLight) return

  // Update sun light position
  threeObj.sunLight.position.copy(newPosition)

  // Aim the sun at the massing center for consistent lighting
  if (threeObj.massing && !hasMassingCenter) {
    new THREE.Box3().setFromObject(threeObj.massing).getCenter(massingCenter)
    hasMassingCenter = true
  }
  const target = hasMassingCenter ? massingCenter : new THREE.Vector3(0,0,0)
  threeObj.sunLight.target.position.copy(target)
  threeObj.sunLight.target.updateMatrixWorld()

  // Control light visibility and intensity based on sun altitude
  const isSunAboveHorizon = altitude > 0
  threeObj.sunLight.visible = isSunAboveHorizon

  if (isSunAboveHorizon) {
    // Gradually increase intensity based on altitude for realistic lighting
    // Max intensity at 30 degrees altitude (π/6 radians)
    const maxAltitude = Math.PI / 6
    const intensityFactor = Math.min(altitude / maxAltitude, 1)
    threeObj.sunLight.intensity = 8 * intensityFactor
  } else {
    // Sun is below horizon, no light
    threeObj.sunLight.intensity = 0
  }
})

const onConfirmDate = (value) => {
  // Vant Calendar emits a Date (or [Date] when range/multiple); normalize
  const v = Array.isArray(value) ? value[0] : value
  const d = new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()))
  selectedDate.value = d
  setDate(d)
  // In duration (heatmap) mode, keep the view static for performance
  if (!isEffect.value) {
    stop()
    showPauseToast('动画已暂停以更新热力图')
  }
  showDatePicker.value = false
}

const goToToday = () => {
  const today = new Date()
  onConfirmDate(today)
}

// North rotation quick adjuster removed (not needed for workflow)

const dragStart = () => {
  stop()
}

// 每次跳转到单体时,记录先记录当前相机位置
const originalCameraPosition = ref()

const initClick = () => {
  const raycaster = new THREE.Raycaster()
  const mouse = new THREE.Vector2()

  let isDragging = false
  const mousedown = () => { isDragging = false }
  const mousemove = () => { isDragging = true }

  const mouseup = (event) => {
    if (!isDragging) {
      if (isShowSingle.value) {
        return
      }
      event.preventDefault()

      mouse.x = (event.clientX / window.innerWidth) * 2 - 1
      mouse.y = -(event.clientY / window.innerHeight) * 2 + 1

      raycaster.setFromCamera(mouse, threeObj.camera)
      const targetRoot = threeObj.massing || threeObj.scene
      const intersects = raycaster.intersectObject(targetRoot, true)

      if (intersects.length > 0 && (intersects[0]?.object.name.includes('Object') || intersects[0]?.object.name.includes('default'))) {
        // 拿到最近的物体
        const clickedObject = intersects[0].object?.parent
        if (!clickedObject) return

        isShowSingle.value = true

        // 隐藏其他模型
        for (let i = threeObj.scene.children.length - 1; i >= 0; i--) {
          const object = threeObj.scene.children[i]
          if (object.isGroup) {
            object.children.forEach((mesh) => {
              if (mesh.uuid !== clickedObject.uuid) {
                mesh.children.forEach(childMesh => {
                  childMesh.material.transparent = true
                  childMesh.material.opacity = 0.08
                })
              }
            })
          }
          if (object.isCSS2DObject) {
            if (object.name !== clickedObject.name) {
              object.element.style.opacity = 0.5
            } else {
              object.element.style.opacity = 1
            }
          }
        }

        originalCameraPosition.value = threeObj.camera.position.clone()
        const toPosition = clickedObject.position.clone()

        // 调整相机位置和角度
        tweenCamera(
          threeObj.camera,
          threeObj.camera.position,
          toPosition,
          666,
          -160,
          () => {
            threeObj.controls.target.copy(clickedObject.position)
          },
          threeObj.controls,
        )
      }
    }
    isDragging = false
  }

  document.addEventListener('mousedown', mousedown)
  document.addEventListener('mousemove', mousemove)
  document.addEventListener('mouseup', mouseup)

  removeMouseDown = () => document.removeEventListener('mousedown', mousedown)
  removeMouseMove = () => document.removeEventListener('mousemove', mousemove)
  removeMouseUp = () => document.removeEventListener('mouseup', mouseup)
}

const backSandbox = () => {
  isShowSingle.value = false

  tweenCamera(
    threeObj.camera,
    threeObj.camera.position,
    originalCameraPosition.value,
    666,
    0,
    () => {
      // Recenter controls on building after returning
      if (threeObj && threeObj.massing) {
        const center = new THREE.Box3().setFromObject(threeObj.massing).getCenter(new THREE.Vector3())
        threeObj.controls.target.copy(center)
        threeObj.controls.update()
      }
    },
  )

  threeObj.scene.children.forEach((child) => {
    if (child.isGroup) {
      child.children.forEach((mesh) => {
        mesh.children.forEach((childMesh) => {
          childMesh.material.opacity = 1
          childMesh.material.transparent = false
        })
      })
    }
  })
}

const changeModelColor = (isDefault) => {
  // Guard: threeObj might still be null if user switches tab before init finishes
  if (!threeObj || !threeObj.scene) return
  const groupContainer = threeObj.scene.children.find(child => child.isGroup)
  if (!groupContainer) return
  const targetGroups = groupContainer.children || []

  targetGroups.forEach(group => {
    group.children.forEach(mesh => {
      // Skip if mesh doesn't have a material
      if (!mesh.material) return

      // Ensure we have an originColor stored; if not, cache it the first time
      if (!mesh.material.originColor) {
        mesh.material.originColor = mesh.material.color.clone()
      }
      if (isDefault) {
        mesh.material.color.setHex(0xfffff0)
      } else {
        mesh.material.color.copy(mesh.material.originColor)
      }
    })
  })
}

const tabStatus = ref('effect')
const isEffect = computed(() => {
  return tabStatus.value === 'effect'
})

const dayProgressPercent = computed(() => {
  const pct = (progress.value / 780) * 100
  if (Number.isNaN(pct)) return 0
  return Math.max(0, Math.min(100, pct))
})
const onChangeStatus = () => {
  if (isEffect.value) {
    // Restore original building colors (effect view)
    if (threeObj && threeObj.massing) restoreOriginalColors(threeObj.massing)
    // Resume sun animation for effect view
    run()
    showPauseToast('太阳动画继续播放')
  } else {
    // Compute/Apply exposure heatmap (duration view)
    // Stop animation to avoid extra render load while computing heatmap
    stop()
    computeAndApplyExposure()
    showPauseToast('动画已暂停以计算热力图')
  }
}

const exposureLegend = computed(() => {
  const buckets = siteConfig.exposure.colorBuckets
  // Titles should correspond to the buckets from siteConfig
  const titles = ['不足', '较弱', '普通', '良好', '优秀', '极佳']
  const legend = []
  let lowerBound = 0

  for (let i = 0; i < buckets.length; i++) {
    const bucket = buckets[i]
    const upperBound = Math.round(bucket.max / 60) // convert minutes to hours

    legend.push({
      title: titles[i] || 'N/A',
      color: bucket.color,
      range: `${lowerBound} - ${upperBound}h`,
    })

    lowerBound = upperBound
  }
  return legend
})

// Lightweight progress UI for exposure compute
const exposureComputing = ref(false)
const exposureProgress = ref(0)
const exposureCancelled = ref(false)

const remainingExposurePct = computed(() => {
  return Math.max(0, 100 - exposureProgress.value)
})

const cancelExposure = () => {
  exposureCancelled.value = true
  exposureComputing.value = false
}

async function computeAndApplyExposure() {
  if (!threeObj || !threeObj.massing) return
  if (exposureComputing.value) return
  const date = selectedDate.value
  const cached = getExposureCache(date)
  if (cached) {
    applyExposureColors({ massing: threeObj.massing, exposureMap: cached, siteConfig })
    return
  }
  exposureCancelled.value = false
  exposureComputing.value = true
  exposureProgress.value = 0
  const exposureMap = await computeDailyExposureForMassing({
    scene: threeObj.scene,
    massing: threeObj.massing,
    date,
    siteConfig,
    onProgress: (p) => { exposureProgress.value = Math.round(p * 100) },
  })
  const cancelled = exposureCancelled.value
  exposureComputing.value = false
  if (!cancelled && exposureMap) {
    applyExposureColors({ massing: threeObj.massing, exposureMap, siteConfig })
  }
}

// Sun path arc (6:00–19:00 for selected date)
// Keep raw THREE objects out of Vue reactivity to avoid proxy errors
const sunPath = shallowRef(null)
const rebuildSunPath = () => {
  if (!threeObj) return
  if (sunPath.value) {
    threeObj.scene.remove(sunPath.value)
    sunPath.value.geometry?.dispose()
    sunPath.value.material?.dispose()
    sunPath.value = null
  }
  const points = []
  const year = selectedDate.value.getUTCFullYear()
  const month = selectedDate.value.getUTCMonth()
  const day = selectedDate.value.getUTCDate()
  for (let m = 0; m <= 780; m += 20) {
    const hours = 6 + Math.floor(m / 60)
    const minutes = m % 60
    const d = new Date(Date.UTC(year, month, day, hours - siteConfig.location.timezoneOffsetHours, minutes))
    const pos = SunCalc.getPosition(d, siteConfig.location.latitude, siteConfig.location.longitude)
    const dir = new THREE.Vector3()
    dir.setFromSphericalCoords(1, Math.PI / 2 - pos.altitude, -pos.azimuth).normalize()
    const p = dir.clone().multiplyScalar(200)
    points.push(p)
  }
  if (points.length >= 2) {
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const material = new THREE.LineBasicMaterial({ color: 0xffcc00 })
    sunPath.value = markRaw(new THREE.Line(geometry, material))
    sunPath.value.name = 'SunPathArc'
    threeObj.scene.add(sunPath.value)
  }
}

watch(selectedDate, () => {
  rebuildSunPath()
  // If Duration tab active, recompute exposure for new date then reapply colors
  if (!isEffect.value && threeObj && threeObj.massing) {
    computeAndApplyExposure()
  }
})

</script>
<template>
  <div id="sunshine">
    <!-- Exposure compute overlay -->
    <div v-if="exposureComputing" class="exposure-overlay">
      <div class="exposure-box">
        <div class="exposure-spinner"></div>
        <div class="exposure-title">正在更新日照热力图</div>
        <div class="exposure-meta">
          <span>完成 {{ exposureProgress }}%</span>
          <span>剩余约 {{ remainingExposurePct }}%</span>
        </div>
        <button type="button" class="exposure-cancel" @click="cancelExposure">稍后再算</button>
      </div>
    </div>
    <transition name="toast-fade">
      <div v-if="pauseToast.visible" class="pause-toast">{{ pauseToast.text }}</div>
    </transition>
    <header>
      <div class="nav">
        <van-tabs v-model:active="tabStatus" @change="onChangeStatus" line-width="16px" title-inactive-color="#969696"
          title-active-color="#0059f0">
          <van-tab title="日照效果" name="effect"></van-tab>
          <van-tab title="日照时长" name="duration"></van-tab>
        </van-tabs>
      </div>
    </header>

    <footer class="ctrl-wrapper">
      <div v-if="isShowSingle" class="back-btn" @click="backSandbox">
        <van-icon name="arrow-left" />
        <span>返回小区</span>
      </div>
      <div v-if="!isEffect" class="duration-legend">
        <div class="legend-scale">
          <span class="legend-extreme legend-extreme--low">低</span>
          <div class="legend-scale__bar">
            <span
              v-for="(item, index) in exposureLegend"
              :key="`segment-${index}`"
              class="legend-scale__segment"
              :style="{ backgroundColor: item.color }"
            ></span>
          </div>
          <span class="legend-extreme legend-extreme--high">高</span>
        </div>
        <div class="legend-labels">
          <div v-for="(item, index) in exposureLegend" :key="`label-${index}`" class="legend-label">
            <span>{{ item.title }}</span>
            <small>{{ item.range }}</small>
          </div>
        </div>
      </div>
      <div class="title">
        <div v-if="isShowSingle" class="back" @click="backSandbox">
          <van-icon name="arrow-left" />
          <span>返回</span>
        </div>
        <span class="project-name">楼栋日照模拟</span>
      </div>
      <div class="sun-ctrl">
        <div class="btn-show-picker" @click="showDatePicker = true">
          {{ dayjs(selectedDate).format('YYYY-MM-DD') }}
          <van-icon name="play" />
        </div>
        <div class="slider">
          <!-- Enhanced current time display -->
          <div class="current-time-display">
            <div class="main-time">{{ timeInfo.curHour }}:{{ timeInfo.curMin }}</div>
            <div class="time-context">{{ getTimeContext() }}</div>
            <div class="time-progress">
              <span class="time-progress__label">{{ timeInfo.startTime }}</span>
              <div class="time-progress__track">
                <div class="time-progress__fill" :style="{ width: dayProgressPercent + '%' }"></div>
                <div class="time-progress__sun" :style="{ left: dayProgressPercent + '%' }"></div>
              </div>
              <span class="time-progress__label">{{ timeInfo.endTime }}</span>
            </div>
          </div>

          <!-- Slider with time markers -->
          <div class="slider-container">
            <div class="slider-wrapper">
              <van-slider v-model="progress" style="width: 100%" :step="5" :min="0" active-color="#0059f0"
                inactive-color="#e8e8e8" bar-height="6px" :max="780" @drag-start="dragStart">
                <template #button>
                  <div class="custom-sun-slider">
                    <img src="../assets/sun.png" ondragstart="return false" alt="" />
                  </div>
                </template>
              </van-slider>
            </div>
            <div class="time-markers">
              <span v-for="marker in timeMarkers" :key="marker.time" class="time-marker">
                {{ marker.time }}
              </span>
            </div>
          </div>
        </div>
        <div class="ctrl-btn" @click="isRunning ? stop() : run()">
          <van-icon v-if="isRunning" size="18" color="#fff" name="pause" />
          <van-icon v-else color="#fff" size="18" name="play" />
        </div>
  </div>

      <!-- North rotation quick adjuster removed -->

    </footer>

    <div class="compass">
      <div class="bg"></div>
      <img src="../assets/compass-point.jpg">
    </div>
    <!-- Desktop-friendly calendar picker -->
    <van-calendar
      :key="calendarKey"
      v-model:show="showDatePicker"
      :default-date="calendarDefaultDate"
      title="选择日期"
      type="single"
      :min-date="new Date(2020, 0, 1)"
      :max-date="new Date(2030, 11, 31)"
      position="center"
      :show-confirm="false"
      :show-mark="false"
      class="calendar-compact"
      @select="onConfirmDate"
      @confirm="onConfirmDate"
    >
      <template #title>
        <div class="calendar-header">
          <span>{{ dayjs(calendarDefaultDate).format('MMM YYYY') }}</span>
          <button type="button" class="calendar-today" @click.stop="goToToday">今天</button>
        </div>
      </template>
    </van-calendar>
    <div class="solar-hud">
      <div>日出 {{ solarTimes.sunrise }} | 日中 {{ solarTimes.solarNoon }} | 日落 {{ solarTimes.sunset }}</div>
    </div>
  </div>
</template>

<style scoped lang="less">
  .ctrl-wrapper {
  position: fixed;
  bottom: 1rem;
  left: 0;
  right: 0;
  margin: auto;
  max-width: 520px;
  background: rgba(255, 255, 255, 0.95);
    padding: 16px 20px;
    border-radius: 18px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.12);
    display: flex;
    flex-direction: column;
    gap: 16px;

  .back-btn {
    position: absolute;
    left: 50%;
    top: -48px;
    transform: translateX(-50%);
    font-size: 14px;
    color: #fff;
    background-color: rgba(51, 48, 48, 0.9);
    padding: 8px 16px;
    border-radius: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    gap: 4px;
    backdrop-filter: blur(4px);
    transition: background-color 0.2s ease;

    &:hover {
      background-color: rgba(51, 48, 48, 1);
    }

    >span {
      font-size: 14px;
    }
  }

  /* Compact desktop calendar */
  :deep(.van-popup--center .calendar-compact) {
    width: 300px;
    height: 320px;
    max-width: 70vw;
    border-radius: 8px;
  }

  :deep(.calendar-compact) {
    .van-calendar__header-title,
    .van-calendar__header-subtitle,
    .van-calendar__weekday,
    .van-calendar__month-title {
      font-size: 12px;
    }

    .van-calendar__month-title {
      padding: 4px 12px;
    }

    .van-calendar__day {
      height: 34px;
      line-height: 34px;
      font-size: 12px;
    }
  }

  .calendar-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px 4px;
    font-size: 13px;
    font-weight: 600;

    >span {
      color: #252525;
      letter-spacing: 0.3px;
    }

    .calendar-today {
      border: none;
      background: #0059f0;
      color: #fff;
      font-size: 12px;
      border-radius: 12px;
      padding: 4px 10px;
      cursor: pointer;
    }
  }


  .duration-legend {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .legend-scale {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .legend-scale__bar {
    display: grid;
    grid-auto-flow: column;
    flex: 1;
    height: 12px;
    border-radius: 999px;
    overflow: hidden;
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.05);
  }

  .legend-scale__segment {
    display: block;
  }

  .legend-extreme {
    font-size: 11px;
    color: #6a6a6a;
    background: rgba(0, 0, 0, 0.05);
    padding: 2px 8px;
    border-radius: 999px;
  }

  .legend-extreme--low {
    background: rgba(4, 254, 189, 0.18);
    color: #068a6b;
  }

  .legend-extreme--high {
    background: rgba(255, 67, 7, 0.18);
    color: #ad2d07;
  }

  .legend-labels {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 4px;
    padding: 0 4px;
  }

  .legend-label {
    text-align: center;
    font-size: 10px;
    color: #444;
    min-width: 0;
    overflow: hidden;

    >small {
      display: block;
      font-size: 9px;
      color: #888;
      margin-top: 1px;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
    }
  }

  .sun-ctrl {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;

    .btn-show-picker {
      font-size: 12px;
      color: #565656;
      padding: 8px 12px;
      background-color: #f4f4f4;
      border-radius: 20px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
      min-width: 0;

      >i {
        transform: rotate(90deg);
        color: #b6b6b6;
        flex-shrink: 0;
      }
    }

    .slider {
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      width: 70%;
      padding: 16px 20px;
      margin: 0;
      gap: 16px;
      backdrop-filter: blur(5px);
    }

    .current-time-display {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 8px;
      width: 100%;

      .main-time {
        font-size: 20px;
        font-weight: 600;
        color: #0059f0;
        line-height: 1.2;
      }

      .time-context {
        font-size: 11px;
        color: #666;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        line-height: 1;
      }

      .time-progress {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        max-width: 280px;

        .time-progress__label {
          font-size: 11px;
          color: #999;
          white-space: nowrap;
          min-width: 32px;
          text-align: center;
        }

        .time-progress__track {
          position: relative;
          flex: 1;
          height: 6px;
          border-radius: 999px;
          background: linear-gradient(90deg, rgba(0, 89, 240, 0.15), rgba(0, 89, 240, 0.35));
          overflow: hidden;
          min-width: 120px;
        }

        .time-progress__fill {
          position: absolute;
          left: 0;
          top: 0;
          bottom: 0;
          border-radius: inherit;
          background: #0059f0;
          transition: width 0.2s ease;
        }

        .time-progress__sun {
          position: absolute;
          top: 50%;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #ffd962;
          box-shadow: 0 0 8px rgba(255, 217, 98, 0.6);
          transform: translate(-50%, -50%);
          transition: left 0.2s ease;
        }
      }
    }

    .slider-container {
      display: flex;
      flex-direction: column;
      gap: 12px;
      width: 100%;
      max-width: 320px;
      padding: 0 4px;
    }

    .slider-wrapper {
      width: 100%;
    }

    .time-markers {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      width: 100%;
      font-size: 10px;
      color: #999;
      pointer-events: none;
      padding: 0 12px;
    }

    .time-marker {
      white-space: nowrap;
      text-align: center;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

  }

  .ctrl-btn {
    display: flex;
    justify-content: center;
    align-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background-color: #1989fa;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 0.2s ease;

    &:hover {
      background-color: #0066cc;
    }
  }

  .title {
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;

    .back {
      position: absolute;
      left: 0;
      cursor: pointer;
      font-size: 14px;
      color: #0059F0;
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .project-name {
      color: #252525;
      font-size: 15px;
      font-weight: 600;
      text-align: center;
    }
  }

  /* north-adjust styles removed */

  /* Responsive adjustments for smaller screens */
  @media (max-width: 480px) {
    .ctrl-wrapper {
      max-width: calc(100vw - 24px);
      padding: 14px 18px;
      gap: 14px;
    }

    .sun-ctrl {
      gap: 12px;
    }

    .slider {
      width: 78%;
      padding: 14px 18px;
      gap: 14px;
    }

    .current-time-display {
      .main-time {
        font-size: 18px;
      }

      .time-progress {
        gap: 10px;
        max-width: 260px;

        .time-progress__label {
          font-size: 11px;
          min-width: 30px;
        }
      }
    }

    .slider-container {
      max-width: 300px;
      gap: 10px;
    }

    .time-markers {
      font-size: 10px;
      padding: 0 10px;
    }

    .btn-show-picker {
      font-size: 12px;
      padding: 7px 12px;
    }

    .legend-labels {
      gap: 3px;
      padding: 0 2px;
    }

    .legend-label {
      font-size: 10px;

      >small {
        font-size: 9px;
        display: block;
      }
    }
  }

  @media (max-width: 400px) {
    .legend-labels {
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      padding: 0 4px;
    }

    .legend-label {
      font-size: 11px;
      padding: 4px 2px;

      >small {
        font-size: 10px;
        display: block;
        margin-top: 2px;
      }
    }
  }

  @media (max-width: 360px) {
    .ctrl-wrapper {
      max-width: calc(100vw - 20px);
      padding: 12px 16px;
    }

    .slider {
      width: 82%;
      padding: 12px 16px;
    }

    .time-markers {
      font-size: 9px;
      padding: 0 6px;
    }

    .current-time-display {
      .time-progress {
        gap: 8px;
        max-width: 240px;

        .time-progress__label {
          font-size: 10px;
          min-width: 28px;
        }
      }
    }

    .legend-labels {
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
      padding: 0 8px;
    }

    .legend-label {
      font-size: 12px;
      padding: 6px 4px;
      text-align: center;

      >small {
        font-size: 11px;
        display: block;
        margin-top: 3px;
        line-height: 1.2;
      }
    }

    .btn-show-picker {
      font-size: 11px;
      padding: 6px 10px;
    }
  }
}

.pause-toast {
  position: fixed;
  top: 18px;
  left: 50%;
  transform: translate(-50%, 0);
  background: rgba(0, 0, 0, 0.75);
  color: #fff;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 12px;
  letter-spacing: 0.3px;
  z-index: 2100;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
}

.toast-fade-enter-active,
.toast-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.toast-fade-enter-from,
.toast-fade-leave-to {
  opacity: 0;
  transform: translate(-50%, -8px);
}

header {
  /deep/ .nav {
    position: absolute;
    left: 0;
    right: 0;
    top: 18px;
    margin: auto;
    width: 174px;
    height: 36px;
    border-radius: 18px;
    background: #fff;
    box-shadow: 0 2px 4px 0 rgba(0, 0, 0, .2);
    overflow: hidden;
    z-index: 100;

    .van-tabs--line .van-tabs__wrap {
      height: 36px;
    }

    .van-tabs__line {
      background-color: #0059F0;
    }

    .van-tabs__nav--line {
      padding-bottom: 10px;
    }
  }
}

.compass {
  left: 50px;
  top: 50px;
  touch-action: none;
  position: absolute;
  -webkit-transform: translate(-50%, -50%);
  transform: translate(-50%, -50%);

  >div {
    width: 80px;
    height: 80px;
    background-size: contain;
    background-image: url('../assets/compass-bg.png');
  }

  >img {
    position: absolute;
    width: 24px;
    left: 50%;
    top: 50%;
    -webkit-transform: translate(-50%, -50%);
    transform: translate(-50%, -50%);
  }
}

.solar-hud {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 130px;
  margin: 0 auto;
  max-width: 520px;
  text-align: center;
  color: #6a6a6a;
  font-size: 12px;
}
</style>

<style lang="less">
.exposure-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.25);
  z-index: 2000;

  .exposure-box {
    background: #fff;
    padding: 20px 24px;
    border-radius: 16px;
    box-shadow: 0 12px 28px rgba(0,0,0,0.2);
    font-size: 14px;
    color: #333;
    min-width: 220px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }

  .exposure-spinner {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    border: 4px solid rgba(0, 89, 240, 0.2);
    border-top-color: #0059f0;
    animation: exposure-spin 0.9s linear infinite;
  }

  .exposure-title {
    font-weight: 600;
    font-size: 15px;
  }

  .exposure-meta {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
    color: #666;
  }

  .exposure-cancel {
    border: none;
    background: rgba(0, 89, 240, 0.12);
    color: #0059f0;
    font-size: 12px;
    padding: 6px 12px;
    border-radius: 999px;
    cursor: pointer;
  }
}

@keyframes exposure-spin {
  to { transform: rotate(360deg); }
}
.custom-sun-slider {
  display: flex;
  justify-content: center;
  align-items: center;
  width: 28px;
  height: 28px;
  background: #fff;
  border-radius: 50%;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
  border: 2px solid #0059f0;

  >img {
    width: 16px;
    height: 16px;
  }
}
</style>
