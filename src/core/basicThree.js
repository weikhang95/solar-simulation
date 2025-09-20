import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import * as TWEEN from 'tween.js'
import * as Stats from 'stats.js'
import { buildMassingGroups } from '@/help/massing'
import { siteConfig } from '@/help/siteConfig'

export class basicThree {
  constructor() {
    this.container = document.querySelector('#sunshine')
    this.modelScale = 1 // 模型缩放倍数
    this.modelUrl // 模型URL

    // three 3要素
    this.renderer // 渲染器
    this.camera // 相机
    this.scene // 场景

    //光源
    this.ambientLight // 环境光
    this.sunLight // 太阳光

    //摄像头控制
    this.controls
    this.renderEvents = []
    this.massing = null

    // 记录原始的旋转中心点
    this.originalTarget

    // lifecycle
    this._disposed = false
    this._rafId = null
    this._paused = false
    this._boundOnResize = this.onWindowResize.bind(this)

    this.init()
  }

  init() {
    this.initScene()
    this.initCamera()
    this.initRender()

    this.orbitHelper()
    this.statsHelper() //性能辅助
    this.animate()

    window.addEventListener('resize', this._boundOnResize)
  }

  initScene() {
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color('#b2e0ff')
    // 柔和填充光，避免场景整体偏暗
    const ambient = new THREE.AmbientLight(0xffffff, 0.25)
    this.scene.add(ambient)

    // 半球光，提供更自然的顶/底部环境色
    const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.6)
    this.scene.add(hemisphereLight)

    this.scene.receiveShadow = true
  }

  initCamera() {
    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      1,
      3000,
    )
    // 相机所在的位置，这是示例,最终的位置还得根据小区大小来选择,如果小区较大
    // 则相机需要更远, fov可能需要更大
    this.camera.position.set(0, 500, 500)
    this.camera.lookAt(new THREE.Vector3(0, 0, 0))
  }

  initRender() {
    const renderer = new THREE.WebGLRenderer({
      antialias: true, // 抗锯齿
      logarithmicDepthBuffer: true,
      alpha: true,
    })

    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    //告诉渲染器需要阴影效果
    renderer.shadowMap.enabled = true
    //RGB模式编码（sRGBEncoding）进行对材质进行渲染,SRGBColorSpace
    // three r158 使用 outputColorSpace
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    // 使用 ACES 提升亮度和对比度观感
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.3

    this.container.appendChild(renderer.domElement)
    this.renderer = renderer
  }

  initLight() {
    this.sunLight = new THREE.DirectionalLight(0xffffff)
    this.sunLight.visible = true
    // 适当降低强度，交由色调映射提升观感
    this.sunLight.intensity = 8

    // Use tighter, configurable shadow settings for better resolution and fewer artifacts
    const sh = siteConfig.shadow || {}
    const b = sh.bounds || { left: -400, right: 400, top: 400, bottom: -400, near: 1, far: 800 }
    const cam = this.sunLight.shadow.camera
    cam.near = Math.max(0.01, b.near ?? 1)
    cam.far = b.far ?? 800
    cam.left = b.left ?? -400
    cam.right = b.right ?? 400
    cam.top = b.top ?? 400
    cam.bottom = b.bottom ?? -400

    this.sunLight.shadow.bias = sh.bias ?? -0.0005 // 减少条纹、摩尔纹
    this.sunLight.shadow.normalBias = sh.normalBias ?? 0.01
    const mapSize = sh.mapSize ?? 4096
    this.sunLight.shadow.mapSize.set(mapSize, mapSize) // 阴影清晰度

    //告诉平行光需要开启阴影投射,物体遮挡阴影
    this.sunLight.castShadow = true
    this.scene.add(this.sunLight)

    // Optional: visualize and tune the shadow frustum
    if (sh.showHelper) {
      this.shadowHelper = new THREE.CameraHelper(this.sunLight.shadow.camera)
      this.scene.add(this.shadowHelper)
    }
  }

  /** 加载模型 */
  loadModel() {
    const loader = new GLTFLoader()
    /**
     * DRACOLoader 解码器介绍:
     * 在Three.js中，加载GLB模型时是否需要DRACOLoader解码器取决于您的模型文件是否使用了Draco压缩。
     * DRACOLoader是一个用于解码Draco压缩网格数据的加载器。
     * 如果您的GLB模型文件中的几何体数据已经通过 Draco 压缩过，那么在加载时就需要使用DRACOLoader进行解码。
     * 如果没有进行Draco压缩，那么直接使用GLTFLoader即可加载，无需额外设置DRACOLoader。
     */
    /**
     * 如果您使用gltf-pipeline工具对模型进行了Draco压缩，
     * 那么在加载这个压缩后的GLTF或GLB文件时，
     * 就需要用到DRACOLoader来解码Draco压缩过的几何数据。
     */

    const dracoLoader = new DRACOLoader()

    /**
     * 设置Draco解码库
     * Path: node_modules/three/examples/jsm/libs/draco文件复制到public文件下
     */
    dracoLoader.setDecoderPath('./draco/')
    dracoLoader.setDecoderConfig({ type: 'js' }) // 使用js方式解压
    dracoLoader.preload() // 初始化_initDecoder 解码器
    loader.setDRACOLoader(dracoLoader) // 设置gltf加载器dracoLoader解码器

    loader.load(
      this.modelUrl,
      (gltf) => {
        const model = gltf.scene

        // 遍历模型中的所有子对象，设置阴影接收和投射属性
        model.traverse((child) => {
          if (child.isMesh) {
            const copyMaterial = child.material.clone()
            copyMaterial.side = THREE.DoubleSide
            copyMaterial.originColor = copyMaterial.color.clone()
            copyMaterial.color.setHex(0xfffff0)
            child.material = copyMaterial

            //物体遮挡阴影
            child.castShadow = true
            child.receiveShadow = true
          }
        })

        model.scale.set(this.modelScale, this.modelScale, this.modelScale)
        this.building = gltf.scene
        this.scene.add(gltf.scene)
        // Focus camera/controls on loaded model for better UX
        this.fitCameraToObject(this.building, 1.2)
        this.originalTarget = this.controls.target.clone()
      },
      undefined,
      function (error) {
        console.error(error)
      },
    )
  }

  initModel() {
    if (this.modelUrl) this.loadModel()
    this.initLight()
    this.basicfloor()
    this.addMassing()
    // Center the camera and controls on initial content for better UX
    if (this.massing) {
      this.fitCameraToObject(this.massing, 1.3)
      // Save this as the new original target for returning "home"
      this.originalTarget = this.controls.target.clone()
    }
  }

  /**
   * 轨道控制器
   * 作用: 用户可以通过鼠标或触摸输入来交互式地旋转、缩放和平移3D视图
   */
  orbitHelper() {
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)

    // 使动画循环使用时阻尼或自转 意思是否有惯性
    this.controls.enableDamping = true

    //是否可以缩放
    this.controls.enableZoom = true
    //设置相机距离原点的最远距离
    this.controls.minDistance = 100
    //设置相机距离原点的最远距离
    this.controls.maxDistance = 800
    //设置相机上下旋转最大角度最大到平面
    this.controls.minPolarAngle = 0
    this.controls.maxPolarAngle = Math.PI / 2 - 0.2

    this.originalTarget = this.controls.target.clone()

    // 指南针
    this.controls.addEventListener('change', () => {
      const rotation = this.camera.rotation
      let rotationDegrees = {
        x: THREE.MathUtils.radToDeg(rotation.x),
        y: THREE.MathUtils.radToDeg(rotation.y),
        z: THREE.MathUtils.radToDeg(rotation.z),
      }
      document.querySelector(".compass>div").style.transform =
        "rotate(" + rotationDegrees.z + "deg)";
    })
  }

  // 创建网格辅助
  gridHelper() {
    var gridHelper = new THREE.GridHelper(20, 20, 0x404040, 0x404040)
    this.scene.add(gridHelper)
  }

  //性能插件
  statsHelper() {
    if (siteConfig.debug) {
      this.stats = new Stats()
      this.stats.dom.style.top = '100px'
      document.body.appendChild(this.stats.dom)
    }
  }

  //坐标轴辅助
  axesHelper() {
    var helper = new THREE.AxesHelper(10)
    this.scene.add(helper)
  }

  onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight
    this.camera.updateProjectionMatrix()
    this.render()
    this.renderer.setSize(window.innerWidth, window.innerHeight)
  }

  render() {
    if (this.stats) this.stats.update()
    this.renderer.render(this.scene, this.camera)
    this.controls.update()
    TWEEN.update()
    if (this.shadowHelper) this.shadowHelper.update()
    this.renderEvents.forEach((e) => {
      if (e && typeof e === 'function') {
        e()
      }
    })
  }

  /** 注册渲染回调事件,以便外界想要在渲染的时候去执行一些事件 */
  registRenderEvent(event) {
    this.renderEvents.push(event)
  }

  animate() {
    if (this._disposed || this._paused) return
    this.render()
    this._rafId = requestAnimationFrame(this.animate.bind(this))
  }

  // Pause continuous rendering to reduce UI jank (e.g., when opening modal overlays)
  pauseRendering() {
    this._paused = true
    if (this._rafId) {
      cancelAnimationFrame(this._rafId)
      this._rafId = null
    }
  }

  // Resume continuous rendering
  resumeRendering() {
    if (this._disposed) return
    if (!this._paused) return
    this._paused = false
    // Render one frame immediately for visual continuity, then resume loop
    this.render()
    this._rafId = requestAnimationFrame(this.animate.bind(this))
  }

  // 设置地面
  basicfloor() {
    const planeGeometry = new THREE.CircleGeometry(siteConfig.ground.radiusMeters)

    // Load base-map texture and crop to preserve original aspect ratio
    const loader = new THREE.TextureLoader()
    const texture = loader.load(siteConfig.ground.textureUrl, (tex) => {
      const img = tex.image
      if (img && img.width && img.height) {
        const imageAspect = img.width / img.height
        // CircleGeometry expects a square UV (1:1). To avoid stretching the
        // non-square image, sample a centered sub-rectangle of the texture.
        if (imageAspect > 1) {
          // Wider than tall: crop left/right equally
          const repeatX = 1 / imageAspect
          tex.repeat.set(repeatX, 1)
          tex.offset.set((1 - repeatX) / 2, 0)
        } else if (imageAspect < 1) {
          // Taller than wide: crop top/bottom equally
          const repeatY = imageAspect
          tex.repeat.set(1, repeatY)
          tex.offset.set(0, (1 - repeatY) / 2)
        } else {
          tex.repeat.set(1, 1)
          tex.offset.set(0, 0)
        }
        tex.wrapS = THREE.ClampToEdgeWrapping
        tex.wrapT = THREE.ClampToEdgeWrapping
        tex.needsUpdate = true
      }
    }, undefined, (err) => {
      console.error('Failed to load ground texture:', siteConfig.ground.textureUrl, err)
    })
    texture.colorSpace = THREE.SRGBColorSpace
    texture.magFilter = THREE.LinearFilter
    texture.minFilter = THREE.LinearMipmapLinearFilter

    // Lit material so the map can receive shadows, with configurable brightness
    const planeMaterial = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 1,
      metalness: 0,
      color: new THREE.Color().setScalar(siteConfig.ground.mapBrightness ?? 1),
    })
    // Optionally bypass tone mapping while still receiving shadows
    planeMaterial.toneMapped = !!(siteConfig.ground.toneMapped)

    this.plane = new THREE.Mesh(planeGeometry, planeMaterial)
    // this.plane.rotation.x = -0.5 * Math.PI
    this.plane.rotation.x = -0.5 * Math.PI
    this.plane.position.y = 0
    // 地面一般不需要向其他物体投射阴影，避免整体变暗
    this.plane.castShadow = false
    //告诉底部平面需要接收阴影
    this.plane.receiveShadow = true
    // Apply north rotation to ground around vertical axis (Y)
    this.plane.rotation.y = THREE.MathUtils.degToRad(siteConfig.ground.northRotationDeg)
    this.scene.add(this.plane)
  }

  // Add placeholder condominium massing (podium + two towers)
  addMassing() {
    const massing = buildMassingGroups(THREE)
    // Apply default offset from config so massing sits at the real site location
    const offset = siteConfig.massing?.offsetMeters || { x: 0, z: 0 }
    massing.position.x = offset.x
    massing.position.z = offset.z
    // Apply absolute yaw (world space) for the building
    const absYaw = siteConfig.massing?.rotationDeg ?? 0
    massing.rotation.y = THREE.MathUtils.degToRad(absYaw)
    this.scene.add(massing)
    this.massing = massing
    // Ensure both ground and massing share the same north rotation on init
    if (typeof this.setNorthRotation === 'function') {
      this.setNorthRotation(siteConfig.ground.northRotationDeg)
    }

    // Point sunlight to the massing center
    if (this.sunLight && this.massing) {
      const center = new THREE.Box3().setFromObject(this.massing).getCenter(new THREE.Vector3())
      this.sunLight.target.position.copy(center)
      this.sunLight.target.updateMatrixWorld()
    }
  }

  // Live update of north rotation for ground + massing
  setNorthRotation(deg) {
    const rad = THREE.MathUtils.degToRad(deg)
    if (this.plane) this.plane.rotation.y = rad
    // Do not modify massing orientation when adjusting ground north
    // The building keeps its absolute yaw from siteConfig.massing.rotationDeg
  }

  // Fit camera and OrbitControls target to an object (e.g., massing)
  // padding: multiplier to add a little extra space around the object
  fitCameraToObject(object, padding = 1.2) {
    if (!object || !this.camera || !this.controls) return

    const box = new THREE.Box3().setFromObject(object)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())

    // Compute distance needed to fit the object in view
    const maxSize = Math.max(size.x, size.y, size.z)
    const fitHeightDistance = maxSize / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2))
    const fitWidthDistance = fitHeightDistance / this.camera.aspect
    const distance = padding * Math.max(fitHeightDistance, fitWidthDistance)

    // Move camera along its current look direction to keep orientation
    const dir = new THREE.Vector3()
    this.camera.getWorldDirection(dir)
    // Position from center back along the view direction
    const newPos = center.clone().sub(dir.multiplyScalar(distance))
    this.camera.position.copy(newPos)

    // Update controls to orbit the object center
    this.controls.target.copy(center)
    this.controls.update()

    // Tune zoom limits to scene scale
    const radius = maxSize * 0.5
    this.controls.minDistance = Math.max(5, radius * 0.2)
    this.controls.maxDistance = Math.max(800, radius * 20)
  }

  // Dispose all resources to avoid leaks
  dispose() {
    if (this._disposed) return
    this._disposed = true
    if (this._rafId) {
      cancelAnimationFrame(this._rafId)
      this._rafId = null
    }
    window.removeEventListener('resize', this._boundOnResize)

    const disposeMaterial = (mat) => {
      if (!mat) return
      // dispose textures if any
      for (const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap']) {
        if (mat[key] && mat[key].dispose) {
          mat[key].dispose()
        }
      }
      if (mat.dispose) mat.dispose()
    }
    const disposeObject = (obj) => {
      if (!obj) return
      obj.traverse((child) => {
        if (child.geometry && child.geometry.dispose) child.geometry.dispose()
        if (Array.isArray(child.material)) child.material.forEach(disposeMaterial)
        else disposeMaterial(child.material)
      })
    }

    disposeObject(this.scene)
    if (this.controls && this.controls.dispose) this.controls.dispose()
    if (this.renderer) {
      this.renderer.dispose()
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement)
      }
    }
    if (this.stats && this.stats.dom && this.stats.dom.parentNode) {
      this.stats.dom.parentNode.removeChild(this.stats.dom)
    }
  }
}
