const driftSamples = 96;
const maxFlakes = 160;
const floatsPerVertex = 4;
const driftFirstVertex = maxFlakes;
const driftVertexCount = driftSamples * 2;
const driftOffset = driftFirstVertex * floatsPerVertex * Float32Array.BYTES_PER_ELEMENT;

const vertexShader = `#version 300 es
  layout(location = 0) in vec4 a_vertex;
  uniform vec2 u_size;
  uniform float u_dpr;
  out vec2 v_detail;

  void main() {
    vec2 position = a_vertex.xy / u_size * 2.0 - 1.0;
    gl_Position = vec4(position.x, -position.y, 0.0, 1.0);
    gl_PointSize = max(1.0, a_vertex.z * u_dpr * 2.0);
    v_detail = a_vertex.zw;
  }
`;

const fragmentShader = `#version 300 es
  precision highp float;
  uniform bool u_drift;
  uniform float u_dpr;
  in vec2 v_detail;
  out vec4 outColor;

  void main() {
    if (u_drift) {
      float crest = smoothstep(0.25, 1.0, v_detail.x);
      vec2 grain = floor(mod(gl_FragCoord.xy / u_dpr, 113.0));
      float sparkle = fract(52.9829 * fract(dot(grain, vec2(0.06711, 0.00584))));
      vec3 snow = mix(vec3(0.49, 0.66, 0.79), vec3(0.90, 0.97, 1.0), crest);
      outColor = vec4(snow + sparkle * 0.065, mix(0.86, 0.99, crest));
    } else {
      vec2 offset = gl_PointCoord * 2.0 - 1.0;
      float distanceSquared = dot(offset, offset);
      float opacity = 1.0 - smoothstep(0.10, 1.0, distanceSquared);
      outColor = vec4(0.88, 0.95, 1.0, opacity * v_detail.y);
    }
  }
`;

function resetFlake(flake, width, height, initial) {
  flake.x = Math.random() * width;
  flake.y = initial ? Math.random() * height : -8 - Math.random() * 65;
  flake.radius = 1 + Math.random() * 2.2;
  flake.speed = 13 + flake.radius * 8;
  flake.phase = Math.random() * Math.PI * 2;
  flake.opacity = 0.32 + Math.random() * 0.58;
  return flake;
}

function createSnowOverlay(gl, createProgram) {
  const program = createProgram(vertexShader, fragmentShader);
  const buffer = gl.createBuffer();
  const attributes = gl.createVertexArray();
  const sizeUniform = gl.getUniformLocation(program, 'u_size');
  const dprUniform = gl.getUniformLocation(program, 'u_dpr');
  const driftUniform = gl.getUniformLocation(program, 'u_drift');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const flakeVertices = new Float32Array(maxFlakes * floatsPerVertex);
  const driftVertices = new Float32Array(driftVertexCount * floatsPerVertex);
  const drift = new Float32Array(driftSamples);
  const driftLimit = new Float32Array(driftSamples);
  let flakes = [];
  let width = 0;
  let height = 0;
  let driftChanged = true;

  // Keep the drift and flakes in separate regions of one reusable vertex buffer.
  gl.bindVertexArray(attributes);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, driftOffset + driftVertices.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, floatsPerVertex, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  for (let i = 0; i < driftSamples; i++) {
    const position = i / (driftSamples - 1);
    const dune = 0.5 + 0.5 * Math.cos((position - 0.17) * Math.PI * 3);
    const ripple = 0.5 + 0.5 * Math.sin(position * Math.PI * 7);
    drift[i] = 0.8 + dune * 1.6 + ripple * 0.6;
    driftLimit[i] = 4 + dune * 8 + ripple * 2;
  }

  function settle(sample, amount) {
    // Spread each deposit across neighboring columns to build soft, uneven slopes.
    const center = Math.round(sample);
    for (let i = Math.max(0, center - 4); i <= Math.min(driftSamples - 1, center + 4); i++) {
      const falloff = Math.max(0, 1 - Math.abs(i - sample) / 5);
      const remaining = Math.max(0, 1 - drift[i] / driftLimit[i]);
      drift[i] += amount * falloff * remaining;
    }
    driftChanged = true;
  }

  function updateFlakes(seconds, dt) {
    for (let i = 0; i < flakes.length; i++) {
      const flake = flakes[i];
      flake.x = (flake.x + (3 + 8 * Math.sin(seconds * 0.45 + flake.phase)) * dt + width) % width;
      flake.y += flake.speed * dt;
      const sample = flake.x / width * (driftSamples - 1);
      const column = Math.min(driftSamples - 2, Math.floor(sample));
      const bankHeight = drift[column] + (drift[column + 1] - drift[column]) * (sample - column);
      if (flake.y + flake.radius >= height - bankHeight) {
        settle(sample, flake.radius * 0.32);
        resetFlake(flake, width, height, false);
      }
      const offset = i * floatsPerVertex;
      flakeVertices[offset] = flake.x;
      flakeVertices[offset + 1] = flake.y;
      flakeVertices[offset + 2] = flake.radius;
      flakeVertices[offset + 3] = flake.opacity;
    }
  }

  function updateDrift() {
    for (let i = 0; i < driftSamples; i++) {
      const x = width * i / (driftSamples - 1);
      const offset = i * floatsPerVertex * 2;
      driftVertices[offset] = x;
      driftVertices[offset + 1] = height - drift[i];
      driftVertices[offset + 2] = 1;
      driftVertices[offset + 4] = x;
      driftVertices[offset + 5] = height;
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, driftOffset, driftVertices);
    driftChanged = false;
  }

  return {
    render(nextWidth, nextHeight, dpr, seconds, dt) {
      if (width !== nextWidth || height !== nextHeight) {
        width = nextWidth;
        height = nextHeight;
        const count = Math.min(maxFlakes, Math.max(36, Math.round(width / 8)));
        flakes = Array.from({ length: count }, () => resetFlake({}, width, height, true));
        driftChanged = true;
      }

      gl.useProgram(program);
      gl.bindVertexArray(attributes);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(sizeUniform, width, height);
      gl.uniform1f(dprUniform, dpr);
      if (!motion.matches) {
        updateFlakes(seconds, dt);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, flakeVertices, 0, flakes.length * floatsPerVertex);
        gl.uniform1i(driftUniform, 0);
        gl.drawArrays(gl.POINTS, 0, flakes.length);
      }
      if (driftChanged) updateDrift();
      gl.uniform1i(driftUniform, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, driftFirstVertex, driftVertexCount);
      gl.bindVertexArray(null);
    },
    dispose() {
      gl.deleteVertexArray(attributes);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    }
  };
}

// Paint one transparent rime tile for every panel to share.
function frostGrain() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 160;
  const ctx = tile.getContext('2d');
  if (!ctx) return 'none';
  ctx.fillStyle = '#e3f3ff';
  for (let i = 0; i < 1100; i++) {
    ctx.globalAlpha = 0.15 + Math.random() * 0.68;
    const size = 0.5 + Math.random() ** 3 * 2;
    ctx.fillRect(Math.random() * tile.width, Math.random() * tile.height, size, size * 0.75);
  }
  return `url("${tile.toDataURL()}")`;
}

export function mountChristmasEffects(stylesheet, hatImage) {
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = stylesheet;
  document.head.append(style);
  document.documentElement.style.setProperty('--christmas-grain', frostGrain());
  document.documentElement.classList.add('christmas-effects');
  const title = document.querySelector('.hero-title');
  const hat = title && document.createElement('img');
  if (hat) {
    hat.alt = '';
    hat.className = 'christmas-title-hat';
    hat.hidden = !style.sheet;
    style.addEventListener('load', () => { hat.hidden = false; }, { once: true });
    hat.src = hatImage;
    title.append(hat);
  }

  let removeSnow;
  try {
    const canvas = document.getElementById('matrix-canvas');
    removeSnow = canvas?.addWebGLOverlay?.(createSnowOverlay);
  } catch (error) {
    console.warn('Christmas snow could not be started', error);
  }

  return () => {
    removeSnow?.();
    hat?.remove();
    style.remove();
    document.documentElement.style.removeProperty('--christmas-grain');
    document.documentElement.classList.remove('christmas-effects');
  };
}
