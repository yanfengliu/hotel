import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { rooms } from './layout.js';
import { suiteDesigns } from './suite-design.js';
import { receptionLights } from './interior-lights.js';
import { softwareWebGL } from './render-profile.js';

// With an orthographic camera both depth and pixel size are linear in metres.
// Use the scene's resolved depth, including animated people, rather than a
// second geometry pass or floor decals that stay behind when objects move.
const common = /* glsl */ `
  varying vec2 coord;
  uniform sampler2D colorMap;
  uniform sampler2D depthMap;
  uniform vec2 pixel;
  uniform float metres;
  uniform float depthRange;
  uniform mat4 clipToWorld;
  uniform float elevation;
  uniform float day;
  uniform vec2 windows[8];

  float depthAt(vec2 offset) {
    return texture2D(depthMap, coord + offset * pixel).x;
  }
`;

const occlusion = common + /* glsl */ `
  float slope(float center, vec2 stepPx) {
    float a = depthAt(-stepPx) - center;
    float b = center - depthAt(stepPx);
    return (abs(a) < abs(b) ? a : b) * depthRange;
  }

  // Reconstruct the local plane on the near side of each discontinuity.
  // Only nearby samples above it block light. Opposite edges of a room
  // must not cast screen-space shadows on one another in the cutaway.
  float contact(float depth) {
    vec3 n = normalize(vec3(-slope(depth, vec2(1,0)), -slope(depth, vec2(0,1)), metres));
    float radius = clamp(.62 / metres, 3., 46.);
    float occ = 0.;
    float seed = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec2 dir = vec2(cos(seed * 1.57),sin(seed * 1.57));
    for (int i=0; i<16; i++) {
      float t = (float(i) + .5) / 16.;
      vec2 offset = round(dir * (1.0 + t*t * radius));
      vec3 ray = vec3(offset * metres, (depth - depthAt(offset)) * depthRange);
      float d = length(ray);
      float angle = max(0., (dot(n,ray) - .003) / d - .055);
      occ += angle * (1. - smoothstep(.20, .95, d));
      dir = mat2(-.73737, .67549, -.67549, -.73737) * dir;
    }
    return clamp(1. - occ * .17, .29, 1.);
  }
  void main() {
    vec3 highlights = max(vec3(0.), texture2D(colorMap,coord).rgb - .66);
    gl_FragColor = vec4(highlights * .52, contact(depthAt(vec2(0))));
  }
`;

const fragment = common + /* glsl */ `
  uniform sampler2D lightMap;
  uniform sampler2D furnitureMap;
  uniform vec3 sconces[2];

  // Filter only the visibility estimate. Keeping the geometry and albedo
  // at native resolution preserves the lettering and fine textile patterns.
  float visibility() {
    vec2 v = pixel * vec2(.65, 1.35);
    float sum = texture2D(lightMap,coord).a * 2.;
    sum += texture2D(lightMap,coord+v).a + texture2D(lightMap,coord-v).a;
    v = vec2(v.y,-v.x);
    sum += texture2D(lightMap,coord+v).a + texture2D(lightMap,coord-v).a;
    return sum / 6.;
  }

  float underFurniture(vec3 p) {
    if (p.y > .15 || abs(p.x)>23.9 || abs(p.z)>15.9) return 1.;
    vec2 at = p.xz / vec2(48.,-32.) + .5;
    float near = textureLod(furnitureMap, at, 2.4).r;
    float wide = textureLod(furnitureMap, at, 4.5).r;
    return 1. - near*.31 - wide*.37;
  }

  // A horizontal floor reflects a ray straight up the image in this
  // roll-free camera. Stop at the first visible surface near the ray.
  vec3 polishedFloor(vec3 base, float depth) {
    float sine = elevation;
    float rise = 2. * sine * sqrt(max(0., 1. - sine*sine));
    float away = 1. - 2.*sine*sine;
    float stepSize = max(.085, metres * 1.6);
    float gloss = .24 + .18 * pow(1. - sine, 3.);
    for (int i=1; i<=23; i++) {
      float dist = stepSize * float(i) * (1. + .035 * float(i));
      vec2 at = coord + vec2(0., dist * rise * pixel.y / metres);
      if (at.y >= 1.) break;
      float delta = (depth - texture2D(depthMap, at).x) * depthRange + dist * away;
      if (delta < 0.) continue;
      float hit = 1. - smoothstep(.12,.42,delta);
      float fade = (1. - smoothstep(1.,3.35,dist)) * smoothstep(0.,.04,1.-at.y);
      vec2 blur = pixel * (.5 + .012 * dist / metres);
      vec3 reflection = texture2D(colorMap,at).rgb * .4;
      reflection += .15 * (texture2D(colorMap,at+blur).rgb + texture2D(colorMap,at-blur).rgb
        + texture2D(colorMap,at+vec2(blur.x,-blur.y)).rgb + texture2D(colorMap,at+vec2(-blur.x,blur.y)).rgb);
      return mix(base, reflection, hit * fade * gloss);
    }
    return base;
  }

  // Broad, indirect light from the window reveals and the street frontage.
  // Direct light still comes through the building's shadow-casting shell.
  float skylight(vec3 p) {
    if (p.z < -5.15) {
      vec2 window = windows[int(clamp(floor((p.x + 16.) * .25),0.,7.))];
      vec3 drift = vec3((p.x-window.x)/window.y, (p.y-1.4)*.55, (p.z+11.88)*.52);
      return 1.28 * exp(-dot(drift,drift));
    }
    float street = max(0., 7.55-p.z);
    return .67 * exp(-.068*street*street);
  }

  void main() {
    float depth = depthAt(vec2(0));
    vec3 p = (clipToWorld * vec4(vec3(coord,depth)*2.-1.,1.)).xyz;
    vec3 color = texture2D(colorMap, coord).rgb;
    float ao = visibility() * underFurniture(p);
    if (abs(p.x) < 16.09 && p.z > -12.05 && p.z < 7.58 && p.y > -.02) {
      bool marble = p.x > -4.1 && p.x < 8.4 && p.z > -2.55;
      if (marble && abs(p.y-.014)<.002) color = polishedFloor(color,depth);
      float bounce = skylight(p);
      color *= 1. + day * (vec3(.015,-.075,-.17) + bounce * vec3(1.52,1.31,1.04));
      if (marble) {
        for (int i=0; i<2; ++i) {
          vec3 diff = p - sconces[i];
          float pool = exp(-dot(diff,diff)*.49);
          color += (color+.015) * vec3(1.7,.79,.26) * pool;
        }
      }
    }
    color *= mix(vec3(1.,.92,.87),vec3(1.),ao) * ao;
    // Slightly deepen indirect shade and retain a warm shoulder on sunlit leaves.
    color *= mix(vec3(1.),vec3(.76,.74,.68)+smoothstep(.05,.74,dot(color,vec3(.27,.66,.07)))*vec3(.49,.43,.35),day);
    color += .21 * textureLod(lightMap,coord,2.5).rgb + .38 * textureLod(lightMap,coord,4.1).rgb;
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createHotelFinish(renderer) {
  // Render once into linear light. Keep highlights above white for brass and
  // light sources until the final filmic conversion to the display.
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const gl = renderer.getContext();
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, hdr ? gl.RGBA16F : gl.RGBA8, gl.SAMPLES);
  const target = new T.WebGLRenderTarget(1,1,{
    type: hdr ? T.HalfFloatType : T.UnsignedByteType,
    depthTexture: new T.DepthTexture(1,1),
    samples: softwareWebGL(renderer) ? 0 : Math.min(4, samples[0] ?? 0),
  });
  const blurOptions = {depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter};
  const light = new T.WebGLRenderTarget(1,1,blurOptions);
  const furniture = new T.WebGLRenderTarget(1536,1024,blurOptions);
  const size = new T.Vector2();
  const uniforms = {
    colorMap: {value:target.texture}, depthMap: {value:target.depthTexture},
    lightMap: {value:light.texture}, furnitureMap: {value:furniture.texture},
    sconces: {value:receptionLights.map(({x,y,z}) => new T.Vector3(x,y,z))},
    clipToWorld: {value:new T.Matrix4()}, pixel: {value:new T.Vector2()},
    depthRange: {value:0}, metres: {value:0}, elevation: {value:0}, day: {value:0},
    windows: {value:rooms.map(room => {
      const {side,window} = suiteDesigns[room.id];
      return new T.Vector2(room.x+side*(window==='arched'?.64:.41),window==='triptych'?1.8:1.4);
    })},
  };
  const quad = fragmentShader => new FullScreenQuad(new T.ShaderMaterial({
    uniforms, depthTest:false, depthWrite:false,
    vertexShader:`varying vec2 coord;
      void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader,
  }));
  const prepass = quad(occlusion), pass = quad(fragment);
  return {
    // Program keys include both tone mapping and color space. Warm the
    // shaders for the linear scene target that will actually receive them.
    compile(scene,camera) {
      const previous=renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      try {
        return renderer.compileAsync(scene,camera);
      } finally {
        renderer.setRenderTarget(previous);
      }
    },
    // Once at startup, project the actual fixed furnishings onto the ground.
    // The two mip levels approximate diffuse shade even beneath a tabletop
    // that hides its own feet. Never include staff, doors or wheeled carts.
    bake(fixed) {
      const camera = new T.OrthographicCamera(-24,24,16,-16,.01,3.79);
      camera.position.set(0,4,0);
      camera.up.set(0,0,-1);
      camera.lookAt(0,0,0);
      const mask = new T.MeshBasicMaterial({side:T.DoubleSide,depthTest:false});
      fixed.background = new T.Color(0);
      fixed.overrideMaterial = mask;
      renderer.setRenderTarget(furniture);
      renderer.render(fixed,camera);
      renderer.setRenderTarget(null);
      fixed.overrideMaterial = null;
      mask.dispose();
    },
    render(scene,camera,daylight) {
      renderer.getDrawingBufferSize(size);
      target.setSize(size.x,size.y);
      light.setSize(size.x,size.y);
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      uniforms.clipToWorld.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
      uniforms.pixel.value.set(1/size.x,1/size.y);
      uniforms.metres.value = (camera.top-camera.bottom) / (camera.zoom * size.y);
      uniforms.depthRange.value = camera.far-camera.near;
      uniforms.elevation.value = camera.matrixWorld.elements[9];
      uniforms.day.value = daylight;
      renderer.setRenderTarget(light);
      prepass.render(renderer);
      renderer.setRenderTarget(null);
      pass.render(renderer);
    },
    dispose() {
      target.dispose();
      light.dispose();
      furniture.dispose();
      prepass.material.dispose();
      // Both passes share FullScreenQuad's triangle.
      pass.material.dispose();
      pass.dispose();
    },
  };
}
