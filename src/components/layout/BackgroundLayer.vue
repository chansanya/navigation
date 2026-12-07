<template>
  <div class="background-layer" aria-hidden="true">
    <div
      v-if="background.type === 'image'"
      class="bg-image"
      :style="{ backgroundImage: `url(${background.value})` }"
    ></div>

    <video
      v-else-if="background.type === 'video' && !videoLoadFailed"
      :key="background.value"
      class="bg-video"
      :src="background.value"
      autoplay
      muted
      loop
      playsinline
      preload="metadata"
      @error="handleVideoError"
    ></video>

    <div v-else class="bg-studio">
      <div class="bg-aurora"></div>
      <div class="bg-mesh-lines"></div>
      <div class="bg-vignette"></div>
      <canvas ref="canvasRef" class="bg-particles-canvas"></canvas>
    </div>

    <div v-if="background.type === 'image' || (background.type === 'video' && !videoLoadFailed)" class="bg-scrim"></div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSettingsStore } from '@/stores/settings'

interface ParticleNode {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  alpha: number
}

const settingsStore = useSettingsStore()
const background = computed(() => settingsStore.background)
const videoLoadFailed = ref(false)
const canvasRef = ref<HTMLCanvasElement | null>(null)

let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null
let nodes: ParticleNode[] = []
let lastFrameTime = 0
let width = 0
let height = 0

function shouldUseParticlesCanvas() {
  return background.value.type === 'particles' || videoLoadFailed.value
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function stopCanvasLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
}

function createNodes(w: number, h: number) {
  const count = Math.min(28, Math.max(12, Math.floor((w * h) / 56000)))
  nodes = Array.from({ length: count }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vx: (Math.random() - 0.5) * 0.28,
    vy: (Math.random() - 0.5) * 0.28,
    r: 0.9 + Math.random() * 1.3,
    alpha: 0.14 + Math.random() * 0.26
  }))
}

function resizeCanvas() {
  const canvas = canvasRef.value
  if (!canvas) return

  width = window.innerWidth
  height = window.innerHeight
  canvas.width = width
  canvas.height = height
  createNodes(width, height)
  drawFrame(true)
}

function drawFrame(staticOnly = false) {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.clearRect(0, 0, width, height)

  const linkDist = 140
  const linkDistSq = linkDist * linkDist

  for (let i = 0; i < nodes.length; i += 1) {
    const a = nodes[i]
    if (!staticOnly) {
      a.x += a.vx
      a.y += a.vy
      if (a.x < 0 || a.x > width) a.vx *= -1
      if (a.y < 0 || a.y > height) a.vy *= -1
    }

    ctx.fillStyle = `rgba(186, 210, 255, ${a.alpha})`
    ctx.beginPath()
    ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2)
    ctx.fill()

    for (let j = i + 1; j < nodes.length; j += 1) {
      const b = nodes[j]
      const dx = a.x - b.x
      const dy = a.y - b.y
      const dSq = dx * dx + dy * dy
      if (dSq < linkDistSq) {
        const lineAlpha = (1 - Math.sqrt(dSq) / linkDist) * 0.09
        ctx.strokeStyle = `rgba(148, 163, 184, ${lineAlpha.toFixed(3)})`
        ctx.lineWidth = 0.75
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }
  }
}

function tick(now: number) {
  if (!shouldUseParticlesCanvas() || document.hidden || prefersReducedMotion()) {
    stopCanvasLoop()
    return
  }

  if (now - lastFrameTime >= 34) {
    lastFrameTime = now
    drawFrame(false)
  }

  rafId = requestAnimationFrame(tick)
}

async function startParticles() {
  stopCanvasLoop()
  await nextTick()
  if (!shouldUseParticlesCanvas() || !canvasRef.value) return

  resizeCanvas()
  if (!document.hidden && !prefersReducedMotion()) {
    lastFrameTime = performance.now()
    rafId = requestAnimationFrame(tick)
  }
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopCanvasLoop()
  } else if (shouldUseParticlesCanvas() && !prefersReducedMotion()) {
    lastFrameTime = performance.now()
    rafId = requestAnimationFrame(tick)
  }
}

watch(() => background.value, async (newBackground) => {
  videoLoadFailed.value = false
  if (newBackground.type === 'particles') {
    await startParticles()
  } else {
    stopCanvasLoop()
  }
}, { immediate: true, deep: true })

onMounted(() => {
  if (shouldUseParticlesCanvas()) {
    startParticles()
  }

  document.addEventListener('visibilitychange', handleVisibilityChange)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (shouldUseParticlesCanvas()) {
        resizeCanvas()
      }
    })
    resizeObserver.observe(document.documentElement)
  } else {
    window.addEventListener('resize', resizeCanvas)
  }
})

onBeforeUnmount(() => {
  stopCanvasLoop()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  } else {
    window.removeEventListener('resize', resizeCanvas)
  }
})

async function handleVideoError() {
  videoLoadFailed.value = true
  await startParticles()
}
</script>

<style scoped>
.background-layer {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background-color: #070a12;
}

.bg-image,
.bg-video,
.bg-studio,
.bg-scrim {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.bg-image {
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}

.bg-video {
  object-fit: cover;
  object-position: center;
  background: #070a12;
}

.bg-scrim {
  background:
    radial-gradient(circle at 50% 20%, rgba(7, 10, 18, 0.25), rgba(7, 10, 18, 0.68)),
    linear-gradient(180deg, rgba(7, 10, 18, 0.24), rgba(7, 10, 18, 0.5));
}

.bg-studio {
  background: linear-gradient(180deg, #070a12 0%, #0b1120 52%, #060911 100%);
}

.bg-aurora {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 68% 44% at 18% 0%, rgba(56, 189, 248, 0.16), transparent 68%),
    radial-gradient(ellipse 56% 42% at 84% 8%, rgba(99, 102, 241, 0.18), transparent 66%),
    radial-gradient(ellipse 46% 36% at 50% 96%, rgba(16, 185, 129, 0.08), transparent 65%);
}

.bg-mesh-lines {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(148, 163, 184, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(148, 163, 184, 0.045) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse 85% 75% at 50% 25%, black 30%, transparent 100%);
  -webkit-mask-image: radial-gradient(ellipse 85% 75% at 50% 25%, black 30%, transparent 100%);
}

.bg-vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 45%, transparent 45%, rgba(4, 6, 12, 0.68) 100%);
}

.bg-particles-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

:global(.theme-cyberpunk) .bg-studio {
  background: #050710;
}

:global(.theme-cyberpunk) .bg-aurora {
  background:
    radial-gradient(ellipse 62% 40% at 15% 4%, rgba(34, 211, 238, 0.18), transparent 68%),
    radial-gradient(ellipse 54% 40% at 86% 12%, rgba(236, 72, 153, 0.16), transparent 68%);
}

:global(.theme-cyberpunk) .bg-mesh-lines {
  background-image:
    linear-gradient(rgba(34, 211, 238, 0.06) 1px, transparent 1px),
    linear-gradient(90deg, rgba(34, 211, 238, 0.06) 1px, transparent 1px);
  background-size: 40px 40px;
}
</style>
