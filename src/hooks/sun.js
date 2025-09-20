/**
 * 功能:太阳光模拟
 * 原理:通过经纬度和位置,计算太阳运行的轨迹
 */

import { reactive, ref, watch } from 'vue'
import * as SunCalc from '@/help/suncalc.js'
import * as THREE from 'three'
import { siteConfig } from '@/help/siteConfig'

export const useSun = () => {
  const curDate = ref(new Date())

  // 当前的建筑位置的经纬度 (MYT 区域坐标)
  const latitude = ref(siteConfig.location.latitude)
  const longitude = ref(siteConfig.location.longitude)

  // 明确的时区设置: 马来西亚时间 MYT (UTC+8)
  const TIMEZONE_OFFSET_HOURS = siteConfig.location.timezoneOffsetHours
  const buildDateForTimezone = (year, month, day, hour, minute) => {
    // 构造出表示指定本地时间 (MYT) 的 Date 对象。
    // 思路: 本地  hour:minute  对应的 UTC 时间 = hour - offset
    return new Date(Date.UTC(year, month, day, hour - TIMEZONE_OFFSET_HOURS, minute))
  }

  const animationHandle = ref()
  const lastTimeMs = ref(0)
  const sunlightPosition = ref()
  const sunAltitude = ref(0) // Add sun altitude tracking
  const progress = ref(0)
  const isRunning = ref(false)

  const timeInfo = reactive({
    startTime: '6:00',
    endTime: '19:00',
    curTime: '',
    curHour: 0,
    curMin: 0,
  })

  const initSun = () => {
    // reset to today by default
    setDate(new Date())
  }

  // 设置日期（使用标准公历日期选择器）
  const setDate = (dateObj) => {
    destroyAnimation()
    curDate.value = dateObj
    progress.value = 0
    updateSolarTimes()
    run()
  }

  const destroyAnimation = () => {
    if (animationHandle.value) {
      cancelAnimationFrame(animationHandle.value)
      animationHandle.value = null
    }
  }

  // 计算太阳的位置
  const calcSunPosition = () => {
    const sunPosition = SunCalc.getPosition(
      curDate.value,
      latitude.value,
      longitude.value,
    )

    // Store the sun altitude for lighting control
    sunAltitude.value = sunPosition.altitude

    const sunDirection = new THREE.Vector3()
    sunDirection.setFromSphericalCoords(
      1,
      Math.PI / 2 - sunPosition.altitude,
      -sunPosition.azimuth,
    )
    sunDirection.normalize()

    //光源到原点的距离
    sunlightPosition.value = sunDirection.clone().multiplyScalar(200)
  }

  // 获取日出/日中/日落时间（用于HUD）
  const solarTimes = reactive({
    sunrise: '',
    solarNoon: '',
    sunset: '',
  })

  const updateSolarTimes = () => {
    const times = SunCalc.getTimes(curDate.value, latitude.value, longitude.value)
    const fmt = (d) => {
      if (!d) return '--:--'
      // Shift the timestamp by the configured site offset from UTC
      const shifted = new Date(d.getTime() + TIMEZONE_OFFSET_HOURS * 60 * 60 * 1000)
      const hh = String(shifted.getUTCHours()).padStart(2, '0')
      const mm = String(shifted.getUTCMinutes()).padStart(2, '0')
      return `${hh}:${mm}`
    }
    solarTimes.sunrise = fmt(times.sunrise)
    solarTimes.solarNoon = fmt(times.solarNoon)
    solarTimes.sunset = fmt(times.sunset)
  }

  const run = () => {
    isRunning.value = true
    destroyAnimation()
    lastTimeMs.value = performance.now()
    requestAnimationFrame(animate)
  }

  const animate = () => {
    if (!isRunning.value) return
    const now = performance.now()
    const dt = Math.max(0, (now - lastTimeMs.value) / 1000)
    lastTimeMs.value = now
    // Make progression time-based: full day (780 minutes) over configured seconds
    const DAY_MINUTES = 780
    const daySeconds = (siteConfig.animation && siteConfig.animation.daySeconds) || 15
    const minutesPerSecond = DAY_MINUTES / daySeconds
    progress.value += dt * minutesPerSecond
    /**
     * 我本来是计算出日出和日落的时间来作为开始和结束时间
     * 后来发现意义不大,普遍的做法是从早上8点到下午4点
     * 所以,我这个示例: 
     * 计算时间为 6~19点, 总分钟数为780
     */
    if (progress.value >= 780) {
      progress.value = 0
      destroyAnimation()
      // 当运行到末尾时,不会马上开始,而是停顿一下再开始, 为了更好的体验
      setTimeout(() => {
        lastTimeMs.value = performance.now()
        animationHandle.value = requestAnimationFrame(animate)
      }, 666)
    } else {
      animationHandle.value = requestAnimationFrame(animate)
    }
  }

  watch(progress, () => {
    progressToDate()
    calcSunPosition()
  })

  const progressToDate = () => {
    // Use integer minutes for stable time display (avoid decimals)
    const total = Math.max(0, progress.value)
    const hours = 6 + Math.floor(total / 60)
    const minutes = Math.floor(total % 60)
    // 以 MYT (UTC+8) 为基准构建时间
    curDate.value = buildDateForTimezone(
      curDate.value.getFullYear(),
      curDate.value.getMonth(),
      curDate.value.getDate(),
      hours,
      minutes,
    )

    // Zero-padded HH and MM strings
    timeInfo.curHour = String(hours).padStart(2, '0')
    timeInfo.curMin = String(minutes).padStart(2, '0')
  }

  const stop = () => {
    isRunning.value = false
    destroyAnimation()
  }

  // Optional validation function for debugging against suncalc.org
  const validateWithSunCalcOrg = (date, lat, lng) => {
    const pos = SunCalc.getPosition(date, lat, lng)
    console.log('Date:', date.toISOString())
    console.log('Altitude:', pos.altitude * 180 / Math.PI, '°')
    console.log('Azimuth:', pos.azimuth * 180 / Math.PI, '°')
  }

  return {
    initSun,
    setDate,
    calcSunPosition,
    sunlightPosition,
    sunAltitude, // Export sun altitude
    progress,
    run,
    stop,
    timeInfo,
    isRunning,
    solarTimes,
    validateWithSunCalcOrg,
  }
}
