/* ---------------------------------------------------------------------
   SOUNDTRACK -- the files live in  public/audio/  and are listed here.
   The browser plays the first entry it can decode. The .m4a is the
   original AAC audio untouched, so it goes first; the .mp3 is a
   transcode kept as the universal fallback for anything that cannot
   decode AAC. Swap the files, keep the names, and nothing else changes.
   Remove them entirely and the garden just stays silent -- every other
   feature keeps working.
   --------------------------------------------------------------------- */
const NIGHT_AUDIO_SOURCES = [
    { src: "audio/night-garden.m4a", type: "audio/mp4"  },
    { src: "audio/night-garden.mp3", type: "audio/mpeg" },
    { src: "audio/night-garden.ogg", type: "audio/ogg"  }
];
const NIGHT_AUDIO_VOLUME = 1.0;   /* 0 = silent .. 1 = full */

(function () {
    'use strict';
    const canvas = document.getElementById('flowerCanvas');
    const infoEl = document.getElementById('info');
    let w = window.innerWidth, h = window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a1f);
    scene.fog = new THREE.FogExp2(0x0a0a1f, 0.0046);

    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 200);
    camera.position.set(0, 1.8, 12);
    camera.lookAt(0, 0.8, 0);

    // Phones are the reason for every choice on these three lines. Each frame
    // costs seven full-screen passes (scene, bright pass, four blur passes,
    // composite), so every pixel is paid for seven times and a retina phone
    // will cook itself at native resolution. Hence the lower ceiling below.
    // MSAA is off there too and costs nothing visually: the scene is drawn into
    // a plain WebGLRenderTarget, which is never multisampled, so `antialias`
    // only ever applied to the final full-screen quad, which cannot alias.
    const MOBILE = (window.matchMedia && window.matchMedia('(pointer:coarse)').matches) ||
                   /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    // 'low-power' is right on a phone and wrong everywhere else: on a laptop or
    // desktop with switchable graphics it is an explicit request for the
    // integrated GPU, so the scene was being handed to the weaker of the two
    // chips on exactly the machines that have a better one sitting idle.
    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !MOBILE,
                                               powerPreference: MOBILE ? 'low-power'
                                                                       : 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, MOBILE ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.86;

    // ---------------- Lighting ----------------
    const ambLight = new THREE.AmbientLight(0x4a3d5c, 0.58); scene.add(ambLight);
    const hemiLight = new THREE.HemisphereLight(0x8899ff, 0x2a1a3a, 0.34); scene.add(hemiLight);

    const mainLight = new THREE.DirectionalLight(0xffe8d8, 1.15);
    mainLight.position.set(-2.5, 6, 3.5);
    mainLight.castShadow = true;
    const shadowRes = MOBILE ? 512 : 1024;
    mainLight.shadow.mapSize.set(shadowRes, shadowRes);
    mainLight.shadow.camera.near = 0.5;
    mainLight.shadow.camera.far = 30;
    mainLight.shadow.bias = -0.0004;
    scene.add(mainLight);

    const fillLight = new THREE.DirectionalLight(0xffb0a0, 0.42);
    fillLight.position.set(3, 2, -2);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xffaa88, 0.85, 12);
    rimLight.position.set(0, 1.5, -2.5); scene.add(rimLight);
    const backRim = new THREE.PointLight(0xaabbff, 0.65, 14);
    backRim.position.set(0, 2.0, -3.8); scene.add(backRim);
    const movingLight = new THREE.PointLight(0xff88aa, 1.05, 10);
    scene.add(movingLight);
    const movingLight2 = new THREE.PointLight(0x88ccff, 0.75, 10);
    scene.add(movingLight2);
    const bottomGlow = new THREE.PointLight(0xff88aa, 0.55, 5);
    bottomGlow.position.set(0, -0.5, 0); scene.add(bottomGlow);
    const centerGlow = new THREE.PointLight(0xffbb88, 2.5, 5);
    centerGlow.position.set(0, 0.35, 0); scene.add(centerGlow);

    // ---------------- Glow sprite helper ----------------
    function makeGlowTexture(stops, size){
        size = size || 128;
        const c = document.createElement('canvas'); c.width = c.height = size;
        const x = c.getContext('2d');
        const g = x.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
        stops.forEach(function(s){ g.addColorStop(s[0], s[1]); });
        x.fillStyle = g; x.fillRect(0, 0, size, size);
        return new THREE.CanvasTexture(c);
    }

    // ---------------- Sky dome (weather-aware; texture set by setWeather) ----------------
    const skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(95, 32, 24), skyMat));

    // ---------------- Moon (lunar maria + soft atmospheric corona) ----------------
    const moonTex = (function(){
        const S = 512, C = S/2, R = 68;
        const c = document.createElement('canvas'); c.width = c.height = S;
        const x = c.getContext('2d');
        // layered atmospheric lunar corona
        const halo = x.createRadialGradient(C, C, R*0.85, C, C, C);
        halo.addColorStop(0.00, 'rgba(255,250,234,0.48)');
        halo.addColorStop(0.14, 'rgba(222,228,255,0.22)');
        halo.addColorStop(0.40, 'rgba(186,200,255,0.08)');
        halo.addColorStop(0.75, 'rgba(160,180,240,0.02)');
        halo.addColorStop(1.00, 'rgba(150,170,240,0)');
        x.fillStyle = halo; x.fillRect(0, 0, S, S);
        // subtle diffraction moon-ring (22° ice halo feel)
        const ring = x.createRadialGradient(C, C, R*1.75, C, C, R*2.35);
        ring.addColorStop(0.0, 'rgba(200,215,255,0)');
        ring.addColorStop(0.5, 'rgba(210,224,255,0.055)');
        ring.addColorStop(1.0, 'rgba(200,215,255,0)');
        x.fillStyle = ring; x.fillRect(0, 0, S, S);
        // lunar disc clipped
        x.save();
        x.beginPath(); x.arc(C, C, R, 0, Math.PI*2); x.clip();
        const disc = x.createRadialGradient(C - R*0.22, C - R*0.22, R*0.08, C, C, R*1.05);
        disc.addColorStop(0.0, '#fffdf5');
        disc.addColorStop(0.68, '#f6efd8');
        disc.addColorStop(0.92, '#dcd6c4');
        disc.addColorStop(1.0, '#b8b6b8');
        x.fillStyle = disc; x.fillRect(C-R, C-R, R*2, R*2);
        // soft lunar maria (seas)
        const maria = [
            [-24,-18,22,18,0.16], [8,-22,18,15,0.14], [24,-6,20,16,0.15],
            [-14,8,26,20,0.12],   [18,16,14,12,0.13], [-32,10,16,14,0.11],
            [36,-16,10,12,0.14],  [0,-4,14,12,0.09]
        ];
        maria.forEach(function(m){
            const mg = x.createRadialGradient(C+m[0], C+m[1], 1, C+m[0], C+m[1], Math.max(m[2], m[3]));
            mg.addColorStop(0, 'rgba(130,136,158,'+m[4]+')');
            mg.addColorStop(0.65, 'rgba(136,142,162,'+(m[4]*0.55)+')');
            mg.addColorStop(1, 'rgba(136,142,162,0)');
            x.fillStyle = mg; x.beginPath(); x.ellipse(C+m[0], C+m[1], m[2], m[3], 0.3, 0, Math.PI*2); x.fill();
        });
        // faint bright Tycho crater highlight
        const ty = x.createRadialGradient(C-8, C+36, 0, C-8, C+36, 18);
        ty.addColorStop(0, 'rgba(255,255,250,0.28)'); ty.addColorStop(1, 'rgba(255,255,250,0)');
        x.fillStyle = ty; x.beginPath(); x.arc(C-8, C+36, 18, 0, Math.PI*2); x.fill();
        x.restore();
        const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
    })();
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, depthWrite: false, fog: false }));
    moon.position.set(-26, 18, -62); moon.scale.setScalar(19); scene.add(moon);
    const moonLight = new THREE.DirectionalLight(0xcfd6ff, 0.28);
    moonLight.position.set(-24, 17, -30); scene.add(moonLight);

    // ---------------- Flower halo (soft bloom fake) ----------------
    const haloTex = makeGlowTexture([
        [0,'rgba(255,255,255,0.5)'],[0.32,'rgba(255,255,255,0.16)'],[1,'rgba(255,255,255,0)']], 256);
    const haloMat = new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, color: 0xffbb88, opacity: 0.42 });
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(0, 0.55, -0.6); halo.scale.setScalar(7.5); scene.add(halo);

    // ---------------- Heart glint: golden starburst inside a violet ring ----------------
    function makeGlintTexture(){
        const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
        const x = c.getContext('2d');
        x.globalCompositeOperation = 'lighter';
        const C = S/2;
        function dot(px, py, r, a, col){
            if (r <= 0 || a <= 0) return;
            const g = x.createRadialGradient(px, py, 0, px, py, r);
            g.addColorStop(0, 'rgba('+col+','+a.toFixed(3)+')');
            g.addColorStop(1, 'rgba('+col+',0)');
            x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, Math.PI*2); x.fill();
        }
        // four long diffraction spikes (up/down/left/right)
        const spikes = [[1,0],[-1,0],[0,1],[0,-1]];
        for (let s = 0; s < spikes.length; s++){
            for (let i = 0; i <= 60; i++){
                const t = i/60, d = t*118;
                dot(C+spikes[s][0]*d, C+spikes[s][1]*d,
                    11*(1-t)+1.4, 0.34*Math.pow(1-t, 1.7), '255,206,132');
            }
        }
        // shorter 45° spikes for a jewelled cross
        const diag = [[0.707,0.707],[-0.707,0.707],[0.707,-0.707],[-0.707,-0.707]];
        for (let s = 0; s < diag.length; s++){
            for (let i = 0; i <= 40; i++){
                const t = i/40, d = t*62;
                dot(C+diag[s][0]*d, C+diag[s][1]*d,
                    7*(1-t)+1.2, 0.16*Math.pow(1-t, 1.8), '255,184,110');
            }
        }
        dot(C, C, 26, 0.45, '255,196,120');   // warm bloom around the core
        dot(C, C, 12, 0.9,  '255,240,214');   // white-hot centre
        dot(C, C, 5,  1.0,  '255,255,255');
        const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
    }
    function makeRingTexture(){
        const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
        const x = c.getContext('2d'); const C = S/2;
        const g = x.createRadialGradient(C, C, 0, C, C, C);
        g.addColorStop(0.00, 'rgba(190,120,255,0)');
        g.addColorStop(0.54, 'rgba(190,120,255,0)');
        g.addColorStop(0.64, 'rgba(206,146,255,0.30)');
        g.addColorStop(0.72, 'rgba(226,182,255,0.85)');   // bright rim
        g.addColorStop(0.80, 'rgba(196,128,255,0.28)');
        g.addColorStop(0.95, 'rgba(170,100,240,0.05)');
        g.addColorStop(1.00, 'rgba(170,100,240,0)');
        x.fillStyle = g; x.fillRect(0, 0, S, S);
        const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
    }
    const glintMat = new THREE.SpriteMaterial({ map: makeGlintTexture(), transparent: true,
        depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
        color: 0xffce96, opacity: 0.9 });
    const ringMat = new THREE.SpriteMaterial({ map: makeRingTexture(), transparent: true,
        depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
        color: 0xb478ff, opacity: 0.7 });
    const glintSprite = new THREE.Sprite(glintMat); glintSprite.renderOrder = 12;
    const ringSprite  = new THREE.Sprite(ringMat);  ringSprite.renderOrder = 11;
    const glintGroup = new THREE.Group();
    glintGroup.add(ringSprite); glintGroup.add(glintSprite);
    scene.add(glintGroup);
    const glintAnchor = new THREE.Vector3();

    // ---------------- Cinematic bloom (real post-processing) ----------------
    // Bright-pass -> separable gaussian at half res (x2 widening taps) -> composite.
    let renderFrame;
    (function(){
        try{
            const dbs = new THREE.Vector2(); renderer.getDrawingBufferSize(dbs);
            const bloomDiv = MOBILE ? 3 : 2;
            let W = Math.max(2, dbs.x), H = Math.max(2, dbs.y),
                BW = Math.max(2, Math.floor(W/bloomDiv)), BH = Math.max(2, Math.floor(H/bloomDiv));
            const parsA = { minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter,
                            format:THREE.RGBAFormat, depthBuffer:true,  stencilBuffer:false };
            const parsB = { minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter,
                            format:THREE.RGBAFormat, depthBuffer:false, stencilBuffer:false };
            const rtScene = new THREE.WebGLRenderTarget(W, H, parsA);
            const rtA = new THREE.WebGLRenderTarget(BW, BH, parsB);
            const rtB = new THREE.WebGLRenderTarget(BW, BH, parsB);
            const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
            const quadScene = new THREE.Scene();
            const quad = new THREE.Mesh(new THREE.PlaneBufferGeometry(2, 2), null);
            quad.frustumCulled = false; quadScene.add(quad);
            const vsh = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
            const brightMat = new THREE.ShaderMaterial({
                uniforms:{ tDiffuse:{value:null}, uThresh:{value:0.78} },
                vertexShader:vsh, fragmentShader:
                'uniform sampler2D tDiffuse; uniform float uThresh; varying vec2 vUv;\n'+
                'void main(){ vec4 c=texture2D(tDiffuse,vUv);\n'+
                '  float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722));\n'+
                '  float f=smoothstep(uThresh,uThresh+0.42,l);\n'+
                '  gl_FragColor=vec4(c.rgb*f,1.0); }' });
            const blurMat = new THREE.ShaderMaterial({
                uniforms:{ tDiffuse:{value:null}, uDir:{value:new THREE.Vector2(1,0)} },
                vertexShader:vsh, fragmentShader:
                'uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;\n'+
                'void main(){ vec4 s=texture2D(tDiffuse,vUv)*0.227027;\n'+
                '  s+=texture2D(tDiffuse,vUv+uDir*1.3846)*0.3162162;\n'+
                '  s+=texture2D(tDiffuse,vUv-uDir*1.3846)*0.3162162;\n'+
                '  s+=texture2D(tDiffuse,vUv+uDir*3.2308)*0.0702703;\n'+
                '  s+=texture2D(tDiffuse,vUv-uDir*3.2308)*0.0702703;\n'+
                '  gl_FragColor=s; }' });
            const compMat = new THREE.ShaderMaterial({
                uniforms:{ tScene:{value:null}, tBloom:{value:null}, uStr:{value:0.40} },
                vertexShader:vsh, fragmentShader:
                'uniform sampler2D tScene; uniform sampler2D tBloom;\n'+
                'uniform float uStr; varying vec2 vUv;\n'+
                'float _hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }\n'+
                'void main(){\n'+
                '  vec3 c=texture2D(tScene,vUv).rgb;\n'+
                '  c+=texture2D(tBloom,vUv).rgb*uStr;\n'+
                // bloom is added after the renderer tone-maps, so it can overshoot 1.0
                // badly. Blend per-channel & luminance roll-off so highlights stay rich
                // and saturated instead of washing out to flat white.
                '  vec3 cExp=vec3(1.0)-exp(-max(c,vec3(0.0))*1.26);\n'+
                '  float lum=dot(c,vec3(0.2126,0.7152,0.0722));\n'+
                '  vec3 cLum=c*(1.0-exp(-max(lum,0.0001)*1.26))/max(lum,0.0001);\n'+
                '  c=mix(cExp,clamp(cLum,0.0,1.0),0.32);\n'+
                '  c=pow(max(c,vec3(0.0)),vec3(0.4545));\n'+
                // gentle filmic micro-contrast + anti-banding dither on dark night skies
                '  c=mix(c, c*c*(3.0-2.0*c), 0.14);\n'+
                '  float dither=(_hash(gl_FragCoord.xy)-0.5)/255.0;\n'+
                '  gl_FragColor=vec4(clamp(c+dither,0.0,1.0),1.0); }' });
            function pass(mat, target){
                quad.material = mat;
                renderer.setRenderTarget(target);
                renderer.render(quadScene, quadCam);
            }
            renderFrame = function(){
                renderer.setRenderTarget(rtScene);
                renderer.render(scene, camera);
                brightMat.uniforms.tDiffuse.value = rtScene.texture;
                pass(brightMat, rtA);
                const blurPasses = smoothMode ? 1 : 2;
                for(let i=0;i<blurPasses;i++){
                    const r = (i===0 ? (smoothMode ? 1.15 : 0.8) : 1.35);
                    blurMat.uniforms.tDiffuse.value = rtA.texture;
                    blurMat.uniforms.uDir.value.set(r/BW, 0); pass(blurMat, rtB);
                    blurMat.uniforms.tDiffuse.value = rtB.texture;
                    blurMat.uniforms.uDir.value.set(0, r/BH); pass(blurMat, rtA);
                }
                compMat.uniforms.tScene.value = rtScene.texture;
                compMat.uniforms.tBloom.value = rtA.texture;
                pass(compMat, null);
            };
            renderFrame.resize = function(){
                renderer.getDrawingBufferSize(dbs);
                const div = smoothMode ? 4 : bloomDiv;
                W = Math.max(2, dbs.x); H = Math.max(2, dbs.y);
                BW = Math.max(2, Math.floor(W/div)); BH = Math.max(2, Math.floor(H/div));
                rtScene.setSize(W, H); rtA.setSize(BW, BH); rtB.setSize(BW, BH);
            };
        } catch(err){
            renderFrame = function(){ renderer.render(scene, camera); };
            renderFrame.resize = function(){};
        }
    })();

    // ---------------- Shared soft particle & surface bump textures ----------------
    const softDotTex = makeGlowTexture([
        [0,'rgba(255,255,255,1)'],[0.26,'rgba(255,255,255,0.78)'],
        [0.62,'rgba(255,255,255,0.18)'],[1,'rgba(255,255,255,0)']], 64);

    // Procedural bump maps: cached once for the whole session so every petal,
    // metal blade, crystal shard, leaf and stem catches orbiting light with
    // crisp micro-relief at almost zero runtime cost.
    function makeSurfaceBump(kind){
        const cw = MOBILE ? 192 : 256, ch = MOBILE ? 384 : 512, sc = cw / 128;
        const c = document.createElement('canvas'); c.width = cw; c.height = ch;
        const x = c.getContext('2d');
        x.fillStyle = '#808080'; x.fillRect(0, 0, cw, ch);

        if (kind === 'metal') {
            // hammered sheet-metal dimples + cooling fissures
            for (let i = 0; i < 160; i++) {
                const bx = Math.random()*cw, by = Math.random()*ch, br = (5+Math.random()*14)*sc;
                const g = x.createRadialGradient(bx, by, 0, bx, by, br);
                const hi = Math.random() > 0.52;
                g.addColorStop(0, hi ? 'rgba(215,215,215,0.14)' : 'rgba(35,35,35,0.18)');
                g.addColorStop(1, 'rgba(128,128,128,0)');
                x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, Math.PI*2); x.fill();
            }
            // central forge ridge & recessed seam channels
            const mid = x.createLinearGradient(cw*0.42, 0, cw*0.58, 0);
            mid.addColorStop(0,'rgba(128,128,128,0)'); mid.addColorStop(0.45,'rgba(230,230,230,0.45)');
            mid.addColorStop(0.5,'rgba(30,30,30,0.65)'); mid.addColorStop(0.55,'rgba(230,230,230,0.45)');
            mid.addColorStop(1,'rgba(128,128,128,0)');
            x.fillStyle = mid; x.fillRect(0, 0, cw, ch);
            x.strokeStyle = 'rgba(20,20,20,0.55)'; x.lineWidth = 1.6*sc;
            for (let k = 1; k < 8; k++) {
                const vx = (k/8)*cw;
                x.beginPath(); x.moveTo(cw*0.5, ch);
                x.quadraticCurveTo(vx, ch*0.52, vx*0.68 + cw*0.16, 12*sc);
                x.stroke();
            }
        } else if (kind === 'glass') {
            // faceted crystalline ridges and frost bevels
            const fac = x.createLinearGradient(0, 0, cw, 0);
            fac.addColorStop(0.00,'#585858'); fac.addColorStop(0.24,'#9a9a9a');
            fac.addColorStop(0.49,'#dcdcdc'); fac.addColorStop(0.51,'#626262');
            fac.addColorStop(0.76,'#a4a4a4'); fac.addColorStop(1.00,'#585858');
            x.fillStyle = fac; x.fillRect(0, 0, cw, ch);
            for (let i = 0; i < 28; i++) {
                const y0 = Math.random()*ch, side = Math.random() < 0.5 ? -1 : 1;
                x.strokeStyle = i%2 ? 'rgba(255,255,255,0.22)' : 'rgba(40,40,40,0.22)';
                x.lineWidth = (0.8 + Math.random()*1.6)*sc;
                x.beginPath(); x.moveTo(cw*0.5, y0);
                x.lineTo(cw*(0.5 + side*(0.2 + Math.random()*0.32)), y0 - (24 + Math.random()*58)*sc);
                x.stroke();
            }
        } else if (kind === 'leaf') {
            // deep botanical leaf midrib and pinnate lateral veins
            for (let i = 0; i < 90; i++) {
                const bx = Math.random()*cw, by = Math.random()*ch, br = (6+Math.random()*14)*sc;
                const g = x.createRadialGradient(bx, by, 0, bx, by, br);
                g.addColorStop(0, i%2 ? 'rgba(180,180,180,0.08)' : 'rgba(80,80,80,0.08)');
                g.addColorStop(1, 'rgba(128,128,128,0)');
                x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, Math.PI*2); x.fill();
            }
            const rib = x.createLinearGradient(cw*0.45, 0, cw*0.55, 0);
            rib.addColorStop(0,'rgba(128,128,128,0)'); rib.addColorStop(0.5,'rgba(240,240,240,0.75)');
            rib.addColorStop(1,'rgba(128,128,128,0)');
            x.fillStyle = rib; x.fillRect(0, ch*0.04, cw, ch*0.96);
            for (let i = 1; i <= 9; i++) {
                const y0 = ch*(0.92 - i*0.085);
                for (let s = -1; s <= 1; s += 2) {
                    x.strokeStyle = 'rgba(215,215,215,0.42)'; x.lineWidth = (1.5 - i*0.08)*sc;
                    x.beginPath(); x.moveTo(cw*0.5, y0);
                    x.quadraticCurveTo(cw*(0.5 + s*0.24), y0 - 18*sc, cw*(0.5 + s*0.46), y0 - 44*sc);
                    x.stroke();
                }
            }
        } else if (kind === 'monocot') {
            // ultra-fine parallel longitudinal monocot grooves (waxy tulip satin)
            for (let i = 0; i < 64; i++) {
                const fx = (i / 63) * cw;
                x.strokeStyle = i % 2 ? 'rgba(210,210,210,0.16)' : 'rgba(60,60,60,0.14)';
                x.lineWidth = 0.85 * sc;
                x.beginPath();
                x.moveTo(cw * 0.5 + (fx - cw * 0.5) * 0.25, ch);
                x.quadraticCurveTo(fx, ch * 0.52, cw * 0.5 + (fx - cw * 0.5) * 0.42, 0);
                x.stroke();
            }
            const keel = x.createLinearGradient(cw * 0.42, 0, cw * 0.58, 0);
            keel.addColorStop(0, 'rgba(128,128,128,0)');
            keel.addColorStop(0.5, 'rgba(220,220,220,0.34)');
            keel.addColorStop(1, 'rgba(128,128,128,0)');
            x.fillStyle = keel; x.fillRect(0, 0, cw, ch);
        } else {
            // organic silk/velvet petal relief: fine longitudinal fibers + branching veins
            x.strokeStyle = 'rgba(255,255,255,0.06)'; x.lineWidth = 0.75*sc;
            for (let i = 0; i < 42; i++) {
                const fx = (i / 41) * cw;
                x.beginPath(); x.moveTo(cw*0.5 + (fx - cw*0.5)*0.22, ch);
                x.quadraticCurveTo(fx, ch*0.5, fx*0.76 + cw*0.12, 4*sc);
                x.stroke();
            }
            // primary curved veins with recessed shadow edge for crisp relief
            for (let vI = 1; vI < 12; vI++) {
                const vx = (vI / 12) * cw;
                const ex = vx * 0.68 + cw * 0.16;
                x.strokeStyle = 'rgba(220,220,220,0.28)'; x.lineWidth = 1.35*sc;
                x.beginPath(); x.moveTo(cw*0.5, ch); x.quadraticCurveTo(vx, ch*0.52, ex, 10*sc); x.stroke();
                x.strokeStyle = 'rgba(65,65,65,0.18)'; x.lineWidth = 0.8*sc;
                x.beginPath(); x.moveTo(cw*0.5+1.2*sc, ch); x.quadraticCurveTo(vx+1.2*sc, ch*0.52, ex+1.0*sc, 10*sc); x.stroke();
            }
            // subtle velvety micro-mottling
            for (let i = 0; i < 80; i++) {
                const bx = Math.random()*cw, by = Math.random()*ch, br = (5+Math.random()*13)*sc;
                const g = x.createRadialGradient(bx, by, 0, bx, by, br);
                g.addColorStop(0, i%2 ? 'rgba(195,195,195,0.07)' : 'rgba(65,65,65,0.07)');
                g.addColorStop(1, 'rgba(128,128,128,0)');
                x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, Math.PI*2); x.fill();
            }
        }
        const t = new THREE.CanvasTexture(c);
        t.anisotropy = 4;
        return t;
    }
    const PETAL_BUMP_SILK  = makeSurfaceBump('silk');
    const PETAL_BUMP_METAL = makeSurfaceBump('metal');
    const PETAL_BUMP_GLASS = makeSurfaceBump('glass');
    const PETAL_BUMP_TULIP = makeSurfaceBump('monocot');
    const LEAF_BUMP        = makeSurfaceBump('leaf');

    // Grazing-angle silk/velvet Fresnel rim & backlit translucency injected into
    // Three.js Phong shader. Uses one shared customProgramCacheKey so every petal
    // ring shares a single compiled shader program with zero hitching on switch.
    function applyPetalSheen(mat, rimStr, rimPow, rimColor) {
        if (!rimStr) return mat;
        const col = new THREE.Color(rimColor !== undefined ? rimColor : 0xffffff);
        mat.customProgramCacheKey = function(){ return 'night_garden_petal_rim_v1'; };
        mat.onBeforeCompile = function(shader) {
            shader.uniforms.uRimStr = { value: rimStr };
            shader.uniforms.uRimPow = { value: rimPow || 2.7 };
            shader.uniforms.uRimCol = { value: col };
            shader.fragmentShader =
                'uniform float uRimStr;\nuniform float uRimPow;\nuniform vec3 uRimCol;\n' +
                shader.fragmentShader.replace(
                    '#include <envmap_fragment>',
                    'float _ndv = abs(dot(normalize(normal), normalize(vViewPosition)));\n' +
                    'float _fres = pow(1.0 - clamp(_ndv, 0.0, 1.0), uRimPow);\n' +
                    'outgoingLight += (diffuseColor.rgb * 0.76 + vec3(0.24)) * uRimCol * _fres * uRimStr;\n' +
                    '#include <envmap_fragment>'
                );
        };
        return mat;
    }

    // ---------------- Petal texture painter ----------------
    function makePetalTexture(cfg) {
        const cw = MOBILE ? 192 : 256, ch = MOBILE ? 384 : 512, sc = cw / 128;
        const c = document.createElement('canvas'); c.width = cw; c.height = ch;
        const ctx = c.getContext('2d');

        const g = ctx.createLinearGradient(0, ch, 0, 0);
        g.addColorStop(0, cfg.base);
        g.addColorStop(cfg.midStop || 0.5, cfg.mid);
        g.addColorStop(1, cfg.tip);
        ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);

        // organic mottling: soft random blobs of light and shade
        const mAlpha = cfg.mottle !== undefined ? cfg.mottle : 0.05;
        if (mAlpha > 0) {
            for (let i = 0; i < 54; i++) {
                const bx = Math.random()*cw, by = Math.random()*ch, br = (8+Math.random()*22)*sc;
                const bg = ctx.createRadialGradient(bx,by,0,bx,by,br);
                const lite = Math.random() > 0.5;
                bg.addColorStop(0, lite ? 'rgba(255,255,255,'+mAlpha+')' : 'rgba(40,10,30,'+(mAlpha*0.8)+')');
                bg.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = bg;
                ctx.beginPath(); ctx.arc(bx,by,br,0,Math.PI*2); ctx.fill();
            }
        }

        // delicate longitudinal silk striations (skip on pure emissive heat maps)
        if (cfg.silk !== false && mAlpha > 0) {
            ctx.strokeStyle = 'rgba(255,255,255,0.032)';
            ctx.lineWidth = 0.75 * sc;
            for (let sI = 1; sI < 28; sI++) {
                const sx = (sI / 28) * cw;
                ctx.beginPath();
                ctx.moveTo(cw * 0.5 + (sx - cw * 0.5) * 0.18, ch);
                ctx.quadraticCurveTo(sx, ch * 0.52, sx * 0.74 + cw * 0.13, 4 * sc);
                ctx.stroke();
            }
        }

        if (cfg.paleEdge !== false) {
            const edge = ctx.createLinearGradient(0, 0, cw, 0);
            edge.addColorStop(0, 'rgba(255,255,255,0.22)');
            edge.addColorStop(0.14, 'rgba(255,255,255,0.03)');
            edge.addColorStop(0.22, 'rgba(255,255,255,0)');
            edge.addColorStop(0.78, 'rgba(255,255,255,0)');
            edge.addColorStop(0.86, 'rgba(255,255,255,0.03)');
            edge.addColorStop(1, 'rgba(255,255,255,0.22)');
            ctx.fillStyle = edge; ctx.fillRect(0, 0, cw, ch);
            // faint luminous kiss along the very tip margin
            const tipSheen = ctx.createLinearGradient(0, 0, 0, ch * 0.14);
            tipSheen.addColorStop(0, 'rgba(255,255,255,0.14)');
            tipSheen.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = tipSheen; ctx.fillRect(0, 0, cw, ch * 0.14);
        }

        // primary botanical veins: either fine parallel monocot lines (tulip)
        // or fanning dicot veins with delicate secondary branching veinlets
        if (cfg.parallelVeins) {
            ctx.strokeStyle = cfg.vein || 'rgba(255,235,190,0.10)';
            ctx.lineWidth = 0.72 * sc;
            for (let vI = 1; vI < 26; vI++) {
                const f = vI / 26;
                const vx = f * cw;
                ctx.beginPath();
                ctx.moveTo(cw * 0.5 + (vx - cw * 0.5) * 0.24, ch);
                ctx.quadraticCurveTo(vx, ch * 0.52, cw * 0.5 + (vx - cw * 0.5) * 0.44, 4 * sc);
                ctx.stroke();
            }
        } else {
            ctx.strokeStyle = cfg.vein || 'rgba(255,255,255,0.08)';
            ctx.lineWidth = 1.05 * sc;
            for (let vI = 1; vI < 10; vI++) {
                const vx = (vI / 10) * cw;
                const ex = vx * 0.65 + cw * 0.175;
                ctx.beginPath();
                ctx.moveTo(cw * 0.5, ch);
                ctx.quadraticCurveTo(vx, ch * 0.5, ex, 8 * sc);
                ctx.stroke();
                // fine secondary branch splitting toward the outer margin
                if (vI !== 5 && cfg.silk !== false) {
                    const side = vI < 5 ? -1 : 1;
                    const mx = 0.25 * cw * 0.5 + 0.5 * vx + 0.25 * ex;
                    const my = ch * 0.52;
                    ctx.save();
                    ctx.lineWidth = 0.55 * sc;
                    ctx.globalAlpha = 0.55;
                    ctx.beginPath();
                    ctx.moveTo(mx, my);
                    ctx.quadraticCurveTo(mx + side * 8 * sc, my - 26 * sc, mx + side * 14 * sc, my - 56 * sc);
                    ctx.stroke();
                    ctx.restore();
                }
            }
        }

        // radiating deep botanical blush at the petal claw (peony heart glow)
        if (cfg.basalFlare) {
            const bf = cfg.basalFlare;
            const reach = (bf.reach || 0.38) * ch;
            const fg = ctx.createRadialGradient(cw * 0.5, ch, 2 * sc, cw * 0.5, ch, reach);
            fg.addColorStop(0.00, 'rgba(' + bf.rgb + ',' + (bf.alpha || 0.55) + ')');
            fg.addColorStop(0.48, 'rgba(' + bf.rgb + ',' + ((bf.alpha || 0.55) * 0.45).toFixed(3) + ')');
            fg.addColorStop(1.00, 'rgba(' + bf.rgb + ',0)');
            ctx.fillStyle = fg;
            ctx.fillRect(0, ch - reach, cw, reach);
            // delicate feathered rays bleeding out of the basal blush
            ctx.strokeStyle = 'rgba(' + bf.rgb + ',' + ((bf.alpha || 0.55) * 0.38).toFixed(3) + ')';
            ctx.lineWidth = 1.6 * sc;
            for (let i = 0; i < 11; i++) {
                const tx = cw * (0.16 + (i / 10) * 0.68);
                const ty = ch - reach * (0.55 + (i % 3) * 0.16);
                ctx.beginPath();
                ctx.moveTo(cw * 0.5, ch);
                ctx.quadraticCurveTo(cw * 0.5 + (tx - cw * 0.5) * 0.45, ch - reach * 0.42, tx, ty);
                ctx.stroke();
            }
        }

        // classic tulip velvet-indigo basal star blotch ringed in molten gold + painterly Rembrandt flames
        if (cfg.tulipHeart) {
            const th = cfg.tulipHeart;
            // luminous golden-amber halo around the heart star
            const hg = ctx.createRadialGradient(cw * 0.5, ch * 0.99, ch * 0.08, cw * 0.5, ch * 0.95, ch * 0.42);
            hg.addColorStop(0.00, 'rgba(255,214,88,0.88)');
            hg.addColorStop(0.45, 'rgba(255,182,56,0.52)');
            hg.addColorStop(0.78, 'rgba(245,112,32,0.16)');
            hg.addColorStop(1.00, 'rgba(245,112,32,0)');
            ctx.fillStyle = hg;
            ctx.fillRect(0, ch * 0.52, cw, ch * 0.48);

            // feathered Rembrandt gold & deep-crimson flames licking upward from the halo
            for (let i = 0; i < 16; i++) {
                const f = (i + 0.5) / 16;
                const fx = cw * (0.10 + f * 0.80);
                const isGold = i % 3 === 0;
                const topY = ch * (0.10 + Math.abs(f - 0.5) * 0.42 + (i % 4) * 0.06);
                const lg = ctx.createLinearGradient(fx, ch * 0.88, fx, topY);
                if (isGold) {
                    lg.addColorStop(0.0, 'rgba(255,216,96,0.56)');
                    lg.addColorStop(0.5, 'rgba(255,176,58,0.28)');
                    lg.addColorStop(1.0, 'rgba(255,200,90,0)');
                } else {
                    lg.addColorStop(0.0, 'rgba(130,8,20,0.42)');
                    lg.addColorStop(0.55, 'rgba(155,14,28,0.26)');
                    lg.addColorStop(1.0, 'rgba(110,6,18,0)');
                }
                ctx.strokeStyle = lg;
                ctx.lineWidth = (isGold ? 2.6 : 4.2) * sc;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(cw * 0.5 + (fx - cw * 0.5) * 0.42, ch * 0.86);
                ctx.bezierCurveTo(
                    fx + (i % 2 ? 7 : -7) * sc, ch * 0.64,
                    fx - (i % 2 ? 5 : -5) * sc, ch * 0.40,
                    cw * 0.5 + (fx - cw * 0.5) * 0.72, topY
                );
                ctx.stroke();
            }

            // velvety midnight-plum basal blotch with crisp pointed star crown
            if (th.blotch !== false) {
                const bg = ctx.createRadialGradient(cw * 0.5, ch, 2 * sc, cw * 0.5, ch * 0.96, ch * 0.21);
                bg.addColorStop(0.00, 'rgba(18,8,28,0.96)');
                bg.addColorStop(0.68, 'rgba(34,12,44,0.88)');
                bg.addColorStop(0.88, 'rgba(64,18,46,0.36)');
                bg.addColorStop(1.00, 'rgba(64,18,46,0)');
                ctx.fillStyle = bg;
                ctx.beginPath();
                ctx.moveTo(cw * 0.16, ch);
                ctx.quadraticCurveTo(cw * 0.34, ch * 0.80, cw * 0.5, ch * 0.76);
                ctx.quadraticCurveTo(cw * 0.66, ch * 0.80, cw * 0.84, ch);
                ctx.closePath();
                ctx.fill();
            }

            // sunlit apricot-gold kiss along the upper rounded rim
            const rim = ctx.createLinearGradient(0, 0, 0, ch * 0.15);
            rim.addColorStop(0.0, 'rgba(255,214,124,0.34)');
            rim.addColorStop(0.5, 'rgba(255,156,78,0.10)');
            rim.addColorStop(1.0, 'rgba(255,156,78,0)');
            ctx.fillStyle = rim; ctx.fillRect(0, 0, cw, ch * 0.15);
        }

        if (cfg.midrib) {
            const rib = ctx.createLinearGradient(cw*0.44, 0, cw*0.56, 0);
            rib.addColorStop(0,'rgba(255,255,255,0)');
            rib.addColorStop(0.5,cfg.midrib);
            rib.addColorStop(1,'rgba(255,255,255,0)');
            ctx.fillStyle = rib; ctx.fillRect(0, 0, cw, ch);
        }

        // fanning colored stripes from the base (orchid lip / veined petals)
        if (cfg.stripes) {
            ctx.strokeStyle = 'rgba('+cfg.stripes.rgb+','+(cfg.stripes.alpha||0.25)+')';
            ctx.lineWidth = (cfg.stripes.width || 2) * sc;
            const n = cfg.stripes.count || 9;
            for (let i = 0; i < n; i++) {
                const tx = cw*0.5 + (i-(n-1)/2)*(cw*0.75/n);
                ctx.beginPath();
                ctx.moveTo(cw*0.5, ch);
                ctx.quadraticCurveTo(cw*0.5+(tx-cw*0.5)*0.4, ch*0.62, tx, ch*(1-(cfg.stripes.len||0.62)));
                ctx.stroke();
            }
        }

        // dark wavy flame streaks rising from the base (tulip)
        if (cfg.flames) {
            ctx.strokeStyle = 'rgba('+cfg.flames.rgb+','+(cfg.flames.alpha||0.16)+')';
            for (let i = 0; i < (cfg.flames.count||5); i++) {
                ctx.lineWidth = (2.5+Math.random()*3.5) * sc;
                const fx = cw*(0.2+Math.random()*0.6);
                ctx.beginPath();
                ctx.moveTo(fx, ch);
                ctx.bezierCurveTo(fx+(Math.random()-0.5)*30*sc, ch*0.7, fx+(Math.random()-0.5)*30*sc, ch*0.5, fx+(Math.random()-0.5)*20*sc, ch*0.28);
                ctx.stroke();
            }
        }

        if (cfg.freckles) {
            for (let i = 0; i < cfg.freckles; i++) {
                const fy = ch - Math.pow(Math.random(), 1.8) * ch * 0.55;
                const fx = cw * 0.5 + (Math.random() - 0.5) * cw * 0.5;
                const r = (1.2 + Math.random() * 2.2) * sc;
                ctx.fillStyle = 'rgba(' + cfg.freckleRGB + ',' + (0.30 + Math.random()*0.30).toFixed(2) + ')';
                ctx.beginPath();
                ctx.ellipse(fx, fy, r, r*0.7, Math.random()*Math.PI, 0, Math.PI*2);
                ctx.fill();
            }
        }

        // jagged glowing cooling cracks branching off a molten spine (Cindervane)
        if (cfg.cracks) {
            const prev = ctx.globalCompositeOperation;
            ctx.globalCompositeOperation = 'lighter';
            const rgb = cfg.cracks.rgb || '255,148,54';
            const count = cfg.cracks.count || 10;
            for (let i = 0; i < count; i++) {
                const t = 0.08 + (i / count) * 0.66;
                const side = (i % 2 === 0) ? 1 : -1;
                let px = cw * 0.5, py = ch * (1 - t);
                const steps = 5 + Math.floor(Math.random() * 4);
                const al = (cfg.cracks.a || 0.42) * Math.pow(1 - t, 0.9);
                ctx.strokeStyle = 'rgba(' + rgb + ',' + al.toFixed(3) + ')';
                ctx.lineWidth = (1.35 * (1 - t * 0.6)) * sc;
                ctx.beginPath(); ctx.moveTo(px, py);
                for (let k = 0; k < steps; k++) {
                    px += side * (4 + Math.random() * 7) * sc;
                    py -= (5 + Math.random() * 12) * sc;
                    ctx.lineTo(px, py);
                }
                ctx.stroke();
            }
            ctx.globalCompositeOperation = prev;
        }

        // sharp geometric ice/glass facet lines (Rimeglass)
        if (cfg.facets) {
            const prev = ctx.globalCompositeOperation;
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 14; i++) {
                const y0 = ch * (0.14 + Math.random() * 0.72);
                const side = i % 2 ? 1 : -1;
                const lg = ctx.createLinearGradient(cw*0.5, y0, cw*(0.5 + side*0.44), y0 - 44*sc);
                lg.addColorStop(0, 'rgba(238,246,255,0.22)');
                lg.addColorStop(0.5, 'rgba(210,224,238,0.08)');
                lg.addColorStop(1, 'rgba(210,224,238,0)');
                ctx.strokeStyle = lg;
                ctx.lineWidth = (0.9 + Math.random() * 1.1) * sc;
                ctx.beginPath(); ctx.moveTo(cw*0.5, y0);
                ctx.lineTo(cw*(0.5 + side*(0.22 + Math.random()*0.26)), y0 - (24 + Math.random()*42)*sc);
                ctx.stroke();
            }
            // crisp hairline silver bevel edge
            const rim = ctx.createLinearGradient(0, 0, cw, 0);
            rim.addColorStop(0.00,'rgba(240,248,255,0.34)'); rim.addColorStop(0.05,'rgba(240,248,255,0)');
            rim.addColorStop(0.95,'rgba(240,248,255,0)');    rim.addColorStop(1.00,'rgba(240,248,255,0.34)');
            ctx.fillStyle = rim; ctx.fillRect(0, 0, cw, ch);
            ctx.globalCompositeOperation = prev;
        }

        // A single hot line piped down the spine of the petal: brightest where it
        // leaves the centre, narrowing and fading toward the tip. Drawn as thin
        // horizontal slices because the taper has to run along the petal's
        // length, which one linear gradient across the texture cannot do. Against
        // a near-black body this becomes the entire read — the flower turns into
        // an outline of light rather than a lit surface.
        if (cfg.spine) {
            const rgb = cfg.spine.rgb || '255,255,255';
            const W = (cfg.spine.w || 7) * sc, A = cfg.spine.a !== undefined ? cfg.spine.a : 0.95;
            const reach = cfg.spine.reach || 1;
            const prev = ctx.globalCompositeOperation;
            ctx.globalCompositeOperation = 'lighter';
            const N = 84, slice = ch / N;
            for (let i = 0; i < N; i++) {
                const t = i / (N - 1);                       // 0 at base, 1 at tip
                if (t > reach) break;
                const wid = W * (1 - 0.80 * t) + 0.5 * sc;
                const al = A * Math.pow(1 - t / reach, 1.6);
                const lg = ctx.createLinearGradient(cw*0.5 - wid*3, 0, cw*0.5 + wid*3, 0);
                lg.addColorStop(0.00, 'rgba(' + rgb + ',0)');
                lg.addColorStop(0.34, 'rgba(' + rgb + ',' + (al*0.22).toFixed(3) + ')');
                lg.addColorStop(0.50, 'rgba(' + rgb + ',' + al.toFixed(3) + ')');
                lg.addColorStop(0.66, 'rgba(' + rgb + ',' + (al*0.22).toFixed(3) + ')');
                lg.addColorStop(1.00, 'rgba(' + rgb + ',0)');
                ctx.fillStyle = lg;
                ctx.fillRect(cw*0.5 - wid*3, ch - (i+1)*slice, wid*6, slice + 1);
            }
            ctx.globalCompositeOperation = prev;
        }

        // A hard four-point star burned into the blade itself. This is the single
        // strongest cue that a petal is glass or polished stone rather than
        // tissue — a soft highlight reads as wet, a spiked one reads as faceted.
        // Painted into the texture rather than hung in front as a sprite, so it
        // travels with the petal and bends with its curl.
        if (cfg.glint) {
            const gx = cw * (cfg.glint.x !== undefined ? cfg.glint.x : 0.5);
            const gy = ch * (1 - (cfg.glint.y !== undefined ? cfg.glint.y : 0.6));
            const R = (cfg.glint.r || 30) * sc, A = cfg.glint.a !== undefined ? cfg.glint.a : 0.9;
            const prev = ctx.globalCompositeOperation;
            ctx.globalCompositeOperation = 'lighter';
            const spike = function(dx, dy, len, wid){
                const lg = ctx.createLinearGradient(gx, gy, gx + dx*len, gy + dy*len);
                lg.addColorStop(0, 'rgba(255,255,255,' + A + ')');
                lg.addColorStop(1, 'rgba(255,255,255,0)');
                ctx.fillStyle = lg;
                ctx.beginPath();
                ctx.moveTo(gx - dy*wid, gy + dx*wid);
                ctx.lineTo(gx + dx*len, gy + dy*len);
                ctx.lineTo(gx + dy*wid, gy - dx*wid);
                ctx.closePath(); ctx.fill();
            };
            spike(0,-1,R*2.0,R*0.10); spike(0,1,R*2.0,R*0.10);     // long axis
            spike(-1,0,R*0.95,R*0.09); spike(1,0,R*0.95,R*0.09);   // short axis
            // subtle secondary 45° micro-glints for diamond-like facet refraction
            const dR = R * 0.42;
            spike(0.707,-0.707,dR,R*0.045); spike(-0.707,0.707,dR,R*0.045);
            spike(-0.707,-0.707,dR,R*0.045); spike(0.707,0.707,dR,R*0.045);
            const core = ctx.createRadialGradient(gx,gy,0,gx,gy,R*0.44);
            core.addColorStop(0, 'rgba(255,255,255,' + Math.min(1,A+0.08) + ')');
            core.addColorStop(0.45, 'rgba(255,255,255,0.30)');
            core.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = core;
            ctx.beginPath(); ctx.arc(gx,gy,R*0.44,0,Math.PI*2); ctx.fill();
            ctx.globalCompositeOperation = prev;
        }

        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = 4;
        tex.encoding = THREE.sRGBEncoding;
        return tex;
    }

    // ---------------- Petal geometry ----------------
    function createPetalGeometry(o) {
        const len=o.len, maxWidth=o.maxWidth;
        const curl=o.curl||0, ruffle=o.ruffle||0, recurve=o.recurve||0,
              fold=o.fold||0, droop=o.droop||0, cup=o.cup||0,
              tipPinch=o.tipPinch||0, widthPow=o.widthPow||0.7, notch=o.notch||0,
              widthBias=o.widthBias||1, crinkle=o.crinkle||0, scallop=o.scallop||0,
              keel=o.keel||0;
        const segU=o.segU||48, segV=o.segV||32;
        const positions=[], uvs=[], indices=[];

        for (let i=0;i<=segU;i++){
            const u=i/segU;
            // widthBias moves the widest point off centre. The raw sine is
            // symmetric (widest at half height, pointed at both ends); a bias
            // above 1 pushes the shoulder up toward the tip, which narrows the
            // base and leaves a broad rounded blade -- a spoon, not a leaf.
            const uw=Math.pow(u,widthBias);
            let width=maxWidth*Math.pow(Math.sin(Math.PI*uw),widthPow);
            width*=(1 - tipPinch*Math.pow(u,3));
            for (let j=0;j<=segV;j++){
                const v=j/segV;
                const curlF   = curl*Math.sin(Math.PI*u)*len*0.22;
                const ruffleF = ruffle*Math.sin(Math.PI*v)*(v<0.5?-1:1)*Math.sin(2*Math.PI*u)*0.32;
                const foldF   = -fold*Math.abs(v-0.5)*2*Math.sin(Math.PI*u)*len*0.14;
                const cupF    = -cup*Math.pow(Math.sin(Math.PI*v),1.2)*Math.sin(Math.PI*u)*len*0.12;
                const recurveF= -recurve*Math.pow(u,2.8)*len*0.42;
                const droopF  = -droop*Math.pow(u,2)*len*0.30;
                const crinkleF= crinkle ? crinkle*(Math.sin(v*Math.PI*7)*0.65 + Math.sin(v*Math.PI*13+0.9)*0.35)*Math.pow(u,1.35)*len*0.055 : 0;
                const keelF   = keel ? -keel*Math.exp(-Math.pow((v-0.5)/0.14,2))*Math.sin(Math.PI*u)*len*0.055 : 0;
                const x=width*(v-0.5);
                const y=curlF+ruffleF+foldF+cupF+recurveF+droopF+crinkleF+keelF;
                // notch: a soft dip at the very tip center (cherry blossom)
                // scallop: organic ruffled silk-crepe upper margin (peony)
                let z=len*u;
                if (notch>0) z -= notch*len*Math.pow(u,10)*Math.exp(-Math.pow((v-0.5)/0.16,2));
                if (scallop>0) z += scallop*len*Math.pow(u,4.5)*(0.58*Math.sin(v*Math.PI*5)+0.42*Math.sin(v*Math.PI*9+1.1));
                positions.push(x,y,z); uvs.push(v,u);
            }
        }
        for (let i=0;i<segU;i++) for (let j=0;j<segV;j++){
            const a=i*(segV+1)+j,b=a+1,cc=a+(segV+1),d=cc+1;
            indices.push(a,b,d,a,d,cc);
        }
        const geo=new THREE.BufferGeometry();
        geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(positions),3));
        geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uvs),2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
    }

    // ---------------- State ----------------
    const flowerGroup = new THREE.Group();
    scene.add(flowerGroup);
    let petalItems=[], coreItems=[], petalRings=[], instItems=[], coreGroup=null, keepsakeMesh=null,
        disposables=[], bloomT=1, bloomDir=1, currentFlower='peony', ringCounter=0;
    function track(o){ disposables.push(o); return o; }
    function clearFlower(){
        while(flowerGroup.children.length) flowerGroup.remove(flowerGroup.children[0]);
        disposables.forEach(function(d){ if(d.dispose) d.dispose(); });
        disposables=[]; petalItems=[]; coreItems=[]; petalRings=[]; instItems=[];
        coreGroup=null; bloomT=0; ringCounter=0;
    }

    // Draws `count` copies of one small mesh in a single call. The seed heads and
    // stamen fields were hundreds of separate meshes each; they are static once
    // placed, so they cost nothing but draw calls, which this removes.
    function addInstanced(geo, mat, count, place, parent){
        const inst=track(new THREE.InstancedMesh(geo,mat,count));
        const d=new THREE.Object3D();
        for(let i=0;i<count;i++){
            d.position.set(0,0,0); d.rotation.set(0,0,0); d.scale.set(1,1,1);
            place(d,i);
            d.updateMatrix(); inst.setMatrixAt(i,d.matrix);
        }
        inst.castShadow=true; inst.receiveShadow=true; inst.frustumCulled=false;
        (parent||coreGroup).add(inst);
        return inst;
    }

    function addInnerSparkles(n, spreadXZ, spreadY, color) {
        const pos=new Float32Array(n*3);
        for(let i=0;i<n;i++){
            pos[i*3]=(Math.random()-0.5)*spreadXZ;
            pos[i*3+1]=(Math.random()-0.5)*spreadY+0.3;
            pos[i*3+2]=(Math.random()-0.5)*spreadXZ;
        }
        const geo=track(new THREE.BufferGeometry());
        geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
        coreGroup.add(new THREE.Points(geo, track(new THREE.PointsMaterial({
            map:softDotTex, size:0.068, color:color||0xffaa88, transparent:true,
            opacity:0.88, depthWrite:false, blending:THREE.AdditiveBlending
        }))));
    }

    // Glistening crystalline dewdrops perched organically near petals and leaves
    const dewGeo = new THREE.SphereGeometry(0.032, 12, 10);
    const dewMat = new THREE.MeshPhongMaterial({
        color:0xeef7ff, emissive:0x1b2a3c, emissiveIntensity:0.35,
        specular:0xffffff, shininess:260, transparent:true, opacity:0.82
    });
    function addDewdrops(count, minR, maxR, yMin, yMax){
        if (!coreGroup) return;
        const pts = [];
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const r = minR + Math.random() * (maxR - minR);
            const y = yMin + Math.random() * (yMax - yMin);
            const s = 0.65 + Math.random() * 0.85;
            pts.push({x:Math.cos(a)*r, y:y, z:Math.sin(a)*r, s:s});
        }
        addInstanced(dewGeo, dewMat, count, function(d, i){
            const p = pts[i];
            d.position.set(p.x, p.y, p.z);
            d.scale.set(p.s, p.s * 0.78, p.s);
        });
    }

    // A ring is one InstancedMesh, not one mesh per petal. Every petal in a ring
    // already shared its geometry and had an identical material; only the
    // transform differed, and a transform is exactly what an instance is. The
    // render is unchanged down to the pixel — a peony simply stops issuing a
    // hundred draw calls (two hundred, counting the shadow pass) to draw itself.
    // The nested azimuth/elevation Groups are gone too: their product is composed
    // straight into the instance matrix in the animation loop, which is less
    // matrix work per frame than the three Object3Ds it replaces.
    const _mA=new THREE.Matrix4(), _mB=new THREE.Matrix4(), _eul=new THREE.Euler(),
          _quat=new THREE.Quaternion(), _vZero=new THREE.Vector3(0,0,0), _vScale=new THREE.Vector3();
    function addRing(cfg) {
        const geo = track(createPetalGeometry(cfg.geo));
        const thisRingPhase = ringCounter++;
        const bumpMap = cfg.bumpMap !== undefined ? cfg.bumpMap : PETAL_BUMP_SILK;
        const mat=track(new THREE.MeshPhongMaterial({
            map:cfg.texture, color:cfg.color!==undefined?cfg.color:0xffffff,
            // an emissiveMap lets a petal glow only where the texture is bright,
            // instead of the whole surface lifting by one flat colour
            emissiveMap:cfg.emissiveMap||null,
            emissive:new THREE.Color(cfg.emissive),
            emissiveIntensity:cfg.emissiveInt!==undefined?cfg.emissiveInt:0.2,
            bumpMap:bumpMap,
            bumpScale:cfg.bumpScale!==undefined?cfg.bumpScale:0.018,
            shininess:cfg.shininess!==undefined?cfg.shininess:110,
            specular:cfg.specular!==undefined?cfg.specular:0xffe6cc,
            transparent:true, opacity:cfg.opacity, side:THREE.DoubleSide
        }));
        const rimStr = cfg.rimStr !== undefined ? cfg.rimStr : (cfg.emissiveMap ? 0 : 0.34);
        if (rimStr > 0) applyPetalSheen(mat, rimStr, cfg.rimPow || 2.6, cfg.rimColor);
        const inst=track(new THREE.InstancedMesh(geo,mat,cfg.count));
        inst.castShadow=true; inst.receiveShadow=true;
        // Instances sit metres away from the geometry's own bounding sphere, so the
        // automatic bounds would cull the ring the moment the camera swings round.
        inst.frustumCulled=false;
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        flowerGroup.add(inst); petalRings.push(inst);

        for (let i=0;i<cfg.count;i++){
            const angle=(i/cfg.count)*Math.PI*2 + (cfg.azOffset||0);
            const elevation = cfg.elevStart + ((cfg.elevEnd!==undefined?cfg.elevEnd:cfg.elevStart)-cfg.elevStart)*(i/cfg.count);

            // the per-petal scale jitter and z-twist never change, so bake them once
            const s=(cfg.scale||1)*(0.92+Math.random()*(cfg.jitter!==undefined?cfg.jitter:0.16));
            _vScale.set(s*(0.94+Math.random()*0.12), s, s);   // organic asymmetry
            _quat.setFromAxisAngle(new THREE.Vector3(0,0,1),(Math.random()-0.5)*0.07);
            const local=new THREE.Matrix4().compose(_vZero,_quat,_vScale);

            petalItems.push({
                inst:inst, index:i, local:local, baseElevation:-elevation*Math.PI/180,
                windOffset:Math.random()*Math.PI*2,
                bloomOffset:angle, twist:cfg.twist!==false, twistAmt:cfg.twistAmt||0.9,
                flutter:cfg.flutter!==undefined?cfg.flutter:1, ringPhase:thisRingPhase
            });
        }
    }

    // ---------------- Stems, calyxes and leaves ----------------
    const leafTex = (function(){
        const cw = 256, ch = 512, c = document.createElement('canvas'); c.width = cw; c.height = ch;
        const x = c.getContext('2d');
        const g = x.createLinearGradient(0, ch, 0, 0);
        g.addColorStop(0, '#183622'); g.addColorStop(0.45, '#2b5a36'); g.addColorStop(0.85, '#3d7448'); g.addColorStop(1, '#508a58');
        x.fillStyle = g; x.fillRect(0, 0, cw, ch);
        // subtle organic chlorophyll mottling
        for (let i = 0; i < 42; i++) {
            const bx = Math.random()*cw, by = Math.random()*ch, br = 12+Math.random()*28;
            const mg = x.createRadialGradient(bx, by, 0, bx, by, br);
            mg.addColorStop(0, i%2 ? 'rgba(130,200,130,0.06)' : 'rgba(10,30,16,0.09)');
            mg.addColorStop(1, 'rgba(0,0,0,0)');
            x.fillStyle = mg; x.beginPath(); x.arc(bx, by, br, 0, Math.PI*2); x.fill();
        }
        // pale translucent margin
        const edge = x.createLinearGradient(0, 0, cw, 0);
        edge.addColorStop(0,'rgba(140,210,150,0.16)'); edge.addColorStop(0.14,'rgba(140,210,150,0)');
        edge.addColorStop(0.86,'rgba(140,210,150,0)'); edge.addColorStop(1,'rgba(140,210,150,0.16)');
        x.fillStyle = edge; x.fillRect(0, 0, cw, ch);
        // central midrib
        const rib = x.createLinearGradient(cw*0.46, 0, cw*0.54, 0);
        rib.addColorStop(0,'rgba(180,228,170,0)'); rib.addColorStop(0.5,'rgba(180,228,170,0.34)');
        rib.addColorStop(1,'rgba(180,228,170,0)');
        x.fillStyle = rib; x.fillRect(0, ch*0.04, cw, ch*0.96);
        // pinnate lateral veins
        for (let i = 1; i <= 9; i++) {
            const y0 = ch*(0.92 - i*0.085);
            for (let s = -1; s <= 1; s += 2) {
                x.strokeStyle = 'rgba(175,224,165,0.22)'; x.lineWidth = Math.max(0.8, 2.2 - i*0.14);
                x.beginPath(); x.moveTo(cw*0.5, y0);
                x.quadraticCurveTo(cw*(0.5 + s*0.24), y0 - 34, cw*(0.5 + s*0.46), y0 - 82);
                x.stroke();
            }
        }
        const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; return t;
    })();

    const stemTex = (function(){
        const c = document.createElement('canvas'); c.width = 64; c.height = 256;
        const x = c.getContext('2d');
        const g = x.createLinearGradient(0, 0, 64, 0);
        g.addColorStop(0, '#22442a'); g.addColorStop(0.5, '#3b6e46'); g.addColorStop(1, '#22442a');
        x.fillStyle = g; x.fillRect(0, 0, 64, 256);
        for (let i = 0; i < 24; i++) {
            x.strokeStyle = i%2 ? 'rgba(130,190,130,0.10)' : 'rgba(12,28,16,0.18)';
            x.lineWidth = 1.2;
            const sx = (i / 24) * 64;
            x.beginPath(); x.moveTo(sx, 0); x.lineTo(sx, 256); x.stroke();
        }
        const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
    })();

    const twigTex = (function(){
        const c = document.createElement('canvas'); c.width = 64; c.height = 256;
        const x = c.getContext('2d');
        x.fillStyle = '#4e3123'; x.fillRect(0, 0, 64, 256);
        for (let i = 0; i < 40; i++) {
            x.fillStyle = i%2 ? 'rgba(145,100,76,0.22)' : 'rgba(30,16,10,0.32)';
            x.fillRect(Math.random()*54, Math.random()*256, 8+Math.random()*16, 1.8);
        }
        const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
    })();

    const stemMat = new THREE.MeshPhongMaterial({ map:stemTex, color:0xd8f0dc, emissive:0x0a1c10,
        bumpMap:stemTex, bumpScale:0.015, shininess:36, specular:0x66886e });
    const leafMat = applyPetalSheen(new THREE.MeshPhongMaterial({ map:leafTex, color:0xe6f8ea,
        emissive:0x0c2212, bumpMap:LEAF_BUMP, bumpScale:0.024, shininess:48,
        specular:0x8eb896, side:THREE.DoubleSide }), 0.24, 2.8, 0xa8e8b8);
    const twigMat = new THREE.MeshPhongMaterial({ map:twigTex, color:0xe8d0c4, emissive:0x1a0f08,
        bumpMap:twigTex, bumpScale:0.025, shininess:22 });

    // Sculpted botanical receptacle & overlapping sepals cradling the underside of a bloom
    const receptacleGeo = (function(){
        const prof = [[0.045, -0.32], [0.075, -0.22], [0.15, -0.12], [0.24, -0.03], [0.22, 0.03]]
            .map(function(p){ return new THREE.Vector2(p[0], p[1]); });
        return new THREE.LatheGeometry(prof, 18);
    })();
    const sepalGeo = createPetalGeometry({
        len:0.62, maxWidth:0.22, curl:0.15, cup:0.45, droop:0.55, tipPinch:0.65, widthPow:0.85, segU:18, segV:10
    });

    function addCalyx(y, scale, mat, sepalMat){
        const grp = new THREE.Group();
        grp.position.y = y || 0;
        grp.scale.setScalar(scale || 1);
        const cup = new THREE.Mesh(receptacleGeo, mat || stemMat);
        cup.castShadow = true; cup.receiveShadow = true;
        grp.add(cup);
        const sMat = sepalMat || leafMat;
        for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 + 0.25;
            const sep = new THREE.Mesh(sepalGeo, sMat);
            sep.position.set(Math.cos(a) * 0.16, -0.06, Math.sin(a) * 0.16);
            sep.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
            sep.rotation.x = 0.42;
            sep.castShadow = true;
            grp.add(sep);
        }
        flowerGroup.add(grp);
        return grp;
    }

    function addStem(cfg){
        const pts = cfg.points.map(function(p){ return new THREE.Vector3(p[0],p[1],p[2]); });
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(
            track(new THREE.TubeGeometry(curve, 36, cfg.radius||0.05, 10, false)),
            cfg.mat||stemMat
        );
        tube.castShadow = true; tube.receiveShadow = true;
        flowerGroup.add(tube);
        if (cfg.calyx !== false) {
            const top = pts[0];
            addCalyx(top.y - 0.02, cfg.calyxScale || ((cfg.radius || 0.05) / 0.052), cfg.mat || stemMat, cfg.leafMat || leafMat);
        }
        (cfg.leaves||[]).forEach(function(L){
            const lg = track(createPetalGeometry({len:L.len||1.5, maxWidth:L.width||0.45,
                curl:0.22, fold:0.38, droop:0.28, tipPinch:0.55, widthPow:0.78, segU:26, segV:16}));
            const leaf = new THREE.Mesh(lg, cfg.leafMat||leafMat);
            const p = curve.getPoint(L.t);
            leaf.position.copy(p);
            leaf.rotation.y = L.angle||0;
            leaf.rotation.x = -(L.tilt!==undefined?L.tilt:-0.9);
            leaf.castShadow = true; leaf.receiveShadow = true;
            flowerGroup.add(leaf);
        });
        return curve;
    }
    function simpleStem(leafA, leafB){
        addStem({points:[[0,0.02,0],[0.05,-1.2,0.02],[-0.06,-2.4,-0.03],[0.02,-3.6,0]],
            radius:0.05,
            leaves:[{t:0.38, angle:leafA||0.7, len:1.75, width:0.52, tilt:-1.0},
                    {t:0.62, angle:(leafB!==undefined?leafB:3.6), len:1.55, width:0.46, tilt:-1.1}]});
    }

    // =====================================================================
    // FLOWER BUILDERS
    // =====================================================================

    function buildPeony(){
        // Paeonia lactiflora ("Sarah Bernhardt" garden peony):
        // broad rounded guard petals cradling a tumbled cloud of silk-crepe
        // ruffled tiers, transitioning through golden-tipped petaloids into a
        // lush arching stamen boss around pale-jade carpels with crimson stigmas.
        const pal=[
            {base:'#d44e78', mid:'#f89cb9', tip:'#ffeef4', flare:'168,24,68',  fa:0.30},
            {base:'#ce4270', mid:'#f68eb0', tip:'#ffe6ef', flare:'168,22,66',  fa:0.35},
            {base:'#c63868', mid:'#f27fa5', tip:'#ffdce9', flare:'164,18,62',  fa:0.40},
            {base:'#be2e5e', mid:'#ec7099', tip:'#ffd0e2', flare:'158,15,58',  fa:0.46},
            {base:'#b42556', mid:'#e4618d', tip:'#ffc2d8', flare:'150,12,54',  fa:0.52},
            {base:'#a81e4e', mid:'#da5280', tip:'#ffb2ce', flare:'140,10,48',  fa:0.56},
            {base:'#9c1846', mid:'#cf4674', tip:'#ffa3c4', flare:'130,8,44',   fa:0.60}];
        const tex=pal.map(function(p){
            return track(makePetalTexture({
                base:p.base, mid:p.mid, tip:p.tip, midStop:0.46, mottle:0.055,
                vein:'rgba(185,48,96,0.12)',
                midrib:'rgba(255,226,238,0.22)',
                basalFlare:{rgb:p.flare, alpha:p.fa, reach:0.40}
            }));
        });
        // Delicate golden-kissed inner petaloids transitioning into the stamen boss
        const petaloidTex=track(makePetalTexture({
            base:'#d96a2a', mid:'#f6a87c', tip:'#ffe9d6', midStop:0.44, mottle:0.04,
            vein:'rgba(255,215,130,0.22)', basalFlare:{rgb:'220,110,24', alpha:0.48, reach:0.42}
        }));

        const GA=2.39996;
        // [count, len, maxWidth, curl, ruffle, elev, palIdx, opacity, cup, crinkle, scallop, recurve, widthBias, widthPow]
        const rings=[
            // Outer guard petals: broad, rounded, gently recurved silk bowl
            [7,  3.55, 2.05, 0.22, 0.34, 46, 0, 0.90, 0.62, 0.25, 0.055, 0.16, 1.24, 0.50],
            [8,  3.28, 1.92, 0.30, 0.36, 56, 0, 0.92, 0.68, 0.35, 0.062, 0.12, 1.22, 0.50],
            [9,  2.98, 1.76, 0.38, 0.36, 65, 1, 0.94, 0.74, 0.45, 0.070, 0.08, 1.20, 0.52],
            // Mid silk-crepe tiers: deeply cupped, scalloped, softly crinkled volume
            [10, 2.66, 1.56, 0.48, 0.34, 73, 1, 0.95, 0.80, 0.55, 0.076, 0.04, 1.18, 0.54],
            [11, 2.34, 1.38, 0.58, 0.30, 81, 2, 0.96, 0.86, 0.65, 0.082, 0.01, 1.16, 0.55],
            [12, 2.04, 1.20, 0.70, 0.26, 88, 3, 0.96, 0.92, 0.72, 0.086, 0.00, 1.14, 0.56],
            [13, 1.76, 1.04, 0.84, 0.22, 95, 3, 0.97, 0.98, 0.78, 0.088, 0.00, 1.12, 0.58],
            [14, 1.48, 0.88, 1.00, 0.18, 102,4, 0.97, 1.04, 0.84, 0.085, 0.00, 1.10, 0.60],
            // Inner ruffled crown curving protectively around the golden heart
            [14, 1.22, 0.72, 1.18, 0.14, 110,5, 0.98, 1.10, 0.90, 0.080, 0.00, 1.08, 0.62],
            [13, 0.98, 0.58, 1.38, 0.10, 118,5, 0.98, 1.15, 0.92, 0.072, 0.00, 1.06, 0.64],
            [11, 0.78, 0.46, 1.56, 0.08, 126,6, 0.99, 1.20, 0.88, 0.065, 0.00, 1.04, 0.66],
            [9,  0.60, 0.36, 1.72, 0.06, 133,6, 0.99, 1.22, 0.82, 0.055, 0.00, 1.02, 0.68]];
        rings.forEach(function(r, idx){
            addRing({
                count:r[0], azOffset:idx*GA, elevStart:r[5], opacity:r[7],
                emissive:pal[r[6]].base, emissiveInt:0.17 + idx*0.005,
                shininess:82, specular:0xffebf2,
                bumpMap:PETAL_BUMP_SILK, bumpScale:0.022,
                rimStr:0.42, rimPow:2.5, rimColor:0xffe4ee,
                texture:tex[r[6]], twistAmt:0.32, jitter:0.18, flutter:0.85,
                geo:{
                    len:r[1], maxWidth:r[2], curl:r[3], ruffle:r[4], cup:r[8],
                    crinkle:r[9], scallop:r[10], recurve:r[11],
                    widthBias:r[12], widthPow:r[13], tipPinch:0.05,
                    segU:44, segV:28
                }
            });
        });
        // Feathery golden-blush petaloid ring bridging stamens and inner petals
        addRing({
            count:14, azOffset:0.35, elevStart:124, opacity:0.95,
            emissive:'#d47820', emissiveInt:0.34, shininess:95, specular:0xfff0d0,
            bumpMap:PETAL_BUMP_SILK, bumpScale:0.018,
            rimStr:0.46, rimPow:2.3, rimColor:0xffe6a8,
            texture:petaloidTex, twist:false, jitter:0.22, flutter:1.1,
            geo:{
                len:0.62, maxWidth:0.22, curl:1.25, ruffle:0.16, cup:0.75,
                crinkle:0.85, scallop:0.10, widthBias:1.15, widthPow:0.65,
                segU:26, segV:14
            }
        });

        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);

        // 4 sculpted pale-celadon carpels tipped with deep crimson-rose curved stigmas
        const carpMat=track(new THREE.MeshPhongMaterial({
            color:0xcce2a2, emissive:0x425c1e, emissiveIntensity:0.28, shininess:55
        }));
        const stigMat=track(new THREE.MeshPhongMaterial({
            color:0xd8285c, emissive:0x8a1034, emissiveIntensity:0.45, shininess:90
        }));
        const carpGeo=track(new THREE.SphereGeometry(0.115, 16, 14));
        const stigGeo=track(new THREE.SphereGeometry(0.048, 12, 10));
        for(let i=0;i<4;i++){
            const a=(i/4)*Math.PI*2 + 0.4;
            const cr=0.10;
            const cMesh=new THREE.Mesh(carpGeo, carpMat);
            cMesh.position.set(Math.cos(a)*cr, 0.24, Math.sin(a)*cr);
            cMesh.scale.set(0.82, 1.65, 0.82);
            cMesh.rotation.z=-Math.cos(a)*0.18; cMesh.rotation.x=Math.sin(a)*0.18;
            coreGroup.add(cMesh);
            const sMesh=new THREE.Mesh(stigGeo, stigMat);
            sMesh.position.set(Math.cos(a)*(cr+0.03), 0.43, Math.sin(a)*(cr+0.03));
            sMesh.scale.set(1.25, 0.72, 0.85);
            sMesh.rotation.y=-a;
            coreGroup.add(sMesh);
        }

        // Lush velvety boss of 260 curving golden filaments & oblong pollen anthers
        const fGeo=track(new THREE.CylinderGeometry(0.011, 0.018, 0.64, 6));
        const aGeo=track(new THREE.SphereGeometry(0.042, 10, 8));
        aGeo.scale(0.75, 1.55, 0.75);  // oblong botanical anther
        const fMat=track(new THREE.MeshPhongMaterial({color:0xffd890, emissive:0x6e3608, emissiveIntensity:0.25, shininess:70}));
        const aMat=track(new THREE.MeshPhongMaterial({color:0xffd54a, emissive:0xff8414, emissiveIntensity:0.78, shininess:110}));
        const stam=[];
        const STAM_N=260;
        for(let i=0;i<STAM_N;i++){
            const a=i*GA, frac=(i+0.5)/STAM_N;
            const rad=0.22 + Math.sqrt(frac)*0.46;
            const tilt=0.22 + Math.sqrt(frac)*0.72;
            const h=0.24 + (1-frac)*0.18 + Math.random()*0.10;
            const dx=Math.cos(a), dz=Math.sin(a);
            const tipR=rad + Math.sin(tilt)*0.30;
            const tipY=h + Math.cos(tilt)*0.32;
            stam.push({
                x:dx*rad, y:h, z:dz*rad, tilt:tilt, a:a,
                ax:dx*tipR, ay:tipY, az:dz*tipR,
                phase:Math.random()*Math.PI*2
            });
        }
        addInstanced(fGeo, fMat, STAM_N, function(d, i){
            const s=stam[i];
            d.position.set(s.x, s.y, s.z);
            d.rotation.set(Math.sin(s.a)*s.tilt, 0, -Math.cos(s.a)*s.tilt);
        });
        const anthInst=addInstanced(aGeo, aMat, STAM_N, function(d, i){
            const s=stam[i];
            d.position.set(s.ax, s.ay, s.az);
            d.rotation.set(Math.sin(s.a)*s.tilt*0.5, -s.a, -Math.cos(s.a)*s.tilt*0.5);
        });
        for(let i=0;i<STAM_N;i++){
            const s=stam[i];
            instItems.push({inst:anthInst, index:i, x:s.ax, z:s.az, baseY:s.ay, phase:s.phase, sway:0.018});
        }

        addInnerSparkles(760, 1.5, 1.0, 0xffd288);
        addDewdrops(16, 0.85, 2.5, 0.18, 0.95);

        // Sturdy rose-flushed peony stem, broad calyx, compound trifoliate foliage & iconic marble side bud
        const pStemMat=track(new THREE.MeshPhongMaterial({
            map:stemTex, color:0xc8dec0, emissive:0x1a1412, bumpMap:stemTex, bumpScale:0.018, shininess:40
        }));
        const pLeafMat=track(applyPetalSheen(new THREE.MeshPhongMaterial({
            map:leafTex, color:0xd4f0da, emissive:0x102216, bumpMap:LEAF_BUMP, bumpScale:0.026,
            shininess:52, specular:0x96c4a0, side:THREE.DoubleSide
        }), 0.25, 2.7, 0xb8e8c6));
        const pCurve=addStem({
            points:[[0,0.02,0],[0.06,-1.15,0.03],[-0.07,-2.35,-0.04],[0.03,-3.6,0]],
            radius:0.062, mat:pStemMat, leafMat:pLeafMat, calyxScale:1.35, leaves:[]
        });
        // Compound trifoliate peony leaves (3 pointed leaflets per petiole)
        const leafletGeo=track(createPetalGeometry({
            len:1.35, maxWidth:0.46, curl:0.22, fold:0.34, droop:0.26, tipPinch:0.62, widthPow:0.78, segU:24, segV:14
        }));
        [{t:0.36, angle:0.75, scale:1.05}, {t:0.58, angle:3.75, scale:0.95}, {t:0.74, angle:2.15, scale:0.82}].forEach(function(cl){
            const base=pCurve.getPoint(cl.t);
            const dx=Math.cos(cl.angle), dz=Math.sin(cl.angle);
            const petEnd=base.clone().add(new THREE.Vector3(dx*0.58*cl.scale, -0.14*cl.scale, dz*0.58*cl.scale));
            const petCur=new THREE.CatmullRomCurve3([base, base.clone().lerp(petEnd,0.5).add(new THREE.Vector3(0,0.05,0)), petEnd]);
            flowerGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(petCur, 10, 0.022*cl.scale, 6, false)), pStemMat));
            // central + 2 flanking leaflets
            [0, -0.68, 0.68].forEach(function(off, j){
                const lf=new THREE.Mesh(leafletGeo, pLeafMat);
                lf.position.copy(petEnd);
                lf.scale.setScalar(cl.scale * (j===0 ? 1.0 : 0.78));
                lf.rotation.y=Math.atan2(dx, dz) + off;
                lf.rotation.x=0.88 + (j===0 ? 0.08 : 0.14);
                lf.castShadow=true; lf.receiveShadow=true;
                flowerGroup.add(lf);
            });
        });

        // Signature plump peony side-bud wrapped in rosy-green sepals
        const budBase=pCurve.getPoint(0.28);
        const budTip=budBase.clone().add(new THREE.Vector3(0.95, 0.52, 0.55));
        const budStem=new THREE.CatmullRomCurve3([
            budBase,
            budBase.clone().lerp(budTip, 0.45).add(new THREE.Vector3(0.12, -0.05, 0.08)),
            budTip
        ]);
        flowerGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(budStem, 14, 0.026, 7, false)), pStemMat));
        const budGrp=new THREE.Group(); budGrp.position.copy(budTip); budGrp.rotation.set(0.28, 0.4, -0.45);
        const budTex=track(makePetalTexture({base:'#d64272', mid:'#fba4c0', tip:'#fff0f6', midStop:0.48, mottle:0.04}));
        const budBall=new THREE.Mesh(track(new THREE.SphereGeometry(0.26, 20, 18)),
            track(applyPetalSheen(new THREE.MeshPhongMaterial({
                map:budTex, color:0xffffff, emissive:0x962048, emissiveIntensity:0.20,
                bumpMap:PETAL_BUMP_SILK, bumpScale:0.018, shininess:110, specular:0xfff0f5
            }), 0.35, 2.6, 0xffdce8)));
        budBall.scale.set(1.0, 1.08, 1.0); budBall.castShadow=true; budGrp.add(budBall);
        const budSepGeo=track(createPetalGeometry({
            len:0.42, maxWidth:0.24, curl:0.65, cup:0.85, tipPinch:0.45, widthPow:0.75, segU:16, segV:10
        }));
        for(let i=0;i<4;i++){
            const a=(i/4)*Math.PI*2;
            const sp=new THREE.Mesh(budSepGeo, pLeafMat);
            sp.position.set(Math.cos(a)*0.08, -0.22, Math.sin(a)*0.08);
            sp.rotation.y=Math.atan2(Math.cos(a), Math.sin(a));
            sp.rotation.x=-1.12;
            budGrp.add(sp);
        }
        // tiny dewdrop resting on the glossy side-bud
        const budDew=new THREE.Mesh(dewGeo, dewMat);
        budDew.position.set(0.14, 0.18, 0.16); budDew.scale.set(0.95, 0.72, 0.95);
        budGrp.add(budDew);
        flowerGroup.add(budGrp);
    }

    function buildRose(){
        // Damask midnight velvet rose: tightly furled burgundy-noir heart
        // unfurling into velvety reflexed pointed outer petals, thorny stem,
        // urn-shaped rose hip, reflexed sepals, and compound rose leaflets.
        const pal=[
            ['#260109','#560515','#881228'],['#32020c','#6c091c','#a21c34'],
            ['#420410','#820f24','#bc2844'],['#540718','#98162e','#d23656'],
            ['#680b20','#ae203c','#e4486a'],['#7c1028','#c42c4a','#f25c80'],
            ['#8e1632','#d43a58','#fa7496']];
        const tex=pal.map(function(p){return track(makePetalTexture({
            base:p[0], mid:p[1], tip:p[2], midStop:0.46,
            vein:'rgba(42,0,10,0.22)', mottle:0.065,
            basalFlare:{rgb:'40,0,10', alpha:0.48, reach:0.34}
        }));});
        const layers=[
            {count:4, len:0.62, wd:0.52, elev:128, cup:1.55, curl:2.15, rec:0.00, ci:0},
            {count:5, len:0.88, wd:0.70, elev:114, cup:1.45, curl:1.85, rec:0.04, ci:0},
            {count:5, len:1.20, wd:0.90, elev:98,  cup:1.30, curl:1.42, rec:0.10, ci:1},
            {count:6, len:1.56, wd:1.12, elev:82,  cup:1.15, curl:0.98, rec:0.18, ci:2},
            {count:7, len:1.92, wd:1.34, elev:66,  cup:0.98, curl:0.56, rec:0.28, ci:3},
            {count:8, len:2.24, wd:1.54, elev:52,  cup:0.82, curl:0.20, rec:0.38, ci:4},
            {count:9, len:2.52, wd:1.72, elev:38,  cup:0.68, curl:-0.10,rec:0.48, ci:5},
            {count:9, len:2.72, wd:1.82, elev:24,  cup:0.55, curl:-0.32,rec:0.56, ci:6}];
        const GA=2.39996;
        layers.forEach(function(L,idx){
            addRing({
                count:L.count, azOffset:idx*GA, elevStart:L.elev, opacity:0.98,
                emissive:pal[L.ci][0], emissiveInt:0.13, shininess:44, specular:0xffb8cc,
                bumpMap:PETAL_BUMP_SILK, bumpScale:0.024,
                rimStr:0.42, rimPow:2.8, rimColor:0xff7098,
                texture:tex[L.ci], twistAmt:0.30, jitter:0.12, flutter:0.55,
                geo:{
                    len:L.len, maxWidth:L.wd, curl:L.curl, recurve:L.rec,
                    ruffle:0.08+idx*0.014, crinkle:0.18+idx*0.04, cup:L.cup,
                    widthBias:1.18, widthPow:0.52, tipPinch:0.18, segU:44, segV:26
                }
            });
        });
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        // Tightly wound velvet bud heart
        const budCore=new THREE.Mesh(track(new THREE.ConeGeometry(0.18, 0.42, 16)),
            track(new THREE.MeshPhongMaterial({color:0x3a020c, emissive:0x220006, emissiveIntensity:0.35, shininess:36})));
        budCore.position.y=0.26; coreGroup.add(budCore);
        addInnerSparkles(620, 1.0, 0.8, 0xff6688);
        addDewdrops(14, 0.55, 1.75, 0.25, 1.25);

        // Thorny crimson-emerald rose stem, plump urn rose-hip & compound rose leaves
        const rStemMat=track(new THREE.MeshPhongMaterial({
            map:stemTex, color:0xc8d8be, emissive:0x1a0e10, bumpMap:stemTex, bumpScale:0.02, shininess:42
        }));
        const thornMat=track(new THREE.MeshPhongMaterial({
            color:0x6e2830, emissive:0x24080c, shininess:55
        }));
        const rCurve=addStem({
            points:[[0,0.02,0],[0.07,-1.15,0.04],[-0.08,-2.4,-0.04],[0.03,-3.6,0]],
            radius:0.056, mat:rStemMat, calyxScale:1.25, leaves:[]
        });
        // Sculpted curved thorns marching down the rose stalk
        const thornGeo=track(new THREE.ConeGeometry(0.034, 0.16, 7));
        for(let i=0;i<8;i++){
            const t=0.14 + i*0.10, a=i*2.2;
            const p=rCurve.getPoint(t);
            const th=new THREE.Mesh(thornGeo, thornMat);
            th.position.set(p.x+Math.cos(a)*0.048, p.y, p.z+Math.sin(a)*0.048);
            th.rotation.y=-a; th.rotation.z=-1.85;
            flowerGroup.add(th);
        }
        // Compound 3-leaflet rose leaves
        const rLeafGeo=track(createPetalGeometry({
            len:1.15, maxWidth:0.52, curl:0.22, fold:0.35, droop:0.22, tipPinch:0.55, widthPow:0.72, segU:22, segV:14
        }));
        [{t:0.38, angle:1.15, s:1.05}, {t:0.64, angle:4.15, s:0.95}].forEach(function(cl){
            const bp=rCurve.getPoint(cl.t), dx=Math.cos(cl.angle), dz=Math.sin(cl.angle);
            const pe=bp.clone().add(new THREE.Vector3(dx*0.48*cl.s, -0.10*cl.s, dz*0.48*cl.s));
            flowerGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([bp, pe]), 8, 0.018, 6, false)), rStemMat));
            [0, -0.78, 0.78].forEach(function(off, j){
                const lf=new THREE.Mesh(rLeafGeo, leafMat);
                lf.position.copy(pe); lf.scale.setScalar(cl.s*(j===0?1:0.74));
                lf.rotation.y=Math.atan2(dx, dz)+off; lf.rotation.x=0.92;
                lf.castShadow=true; flowerGroup.add(lf);
            });
        });
    }

    function buildDahlia(){
        // Ball dahlia (cafe-au-lait sunset blush): a neat sphere with a flattened top,
        // every petal rolled inward into a tiny luminous tube.
        const pal=[
            ['#c85c5a','#e88c78','#fbe0d2'],['#d86e66','#f2a088','#fde8dc'],
            ['#e68674','#f8b89e','#fef0e6'],['#f2a08c','#fcd0ba','#fff6f0']];
        const tex=pal.map(function(p){return track(makePetalTexture({
            base:p[0], mid:p[1], tip:p[2], midStop:0.48,
            midrib:'rgba(255,244,232,0.45)', mottle:0.045,
            basalFlare:{rgb:'185,68,60', alpha:0.35, reach:0.36}
        }));});
        const golden=2.39996, R=1.68;
        const elevs=[-14,-2,11,24,36,48,59,69,78,85,90];
        elevs.forEach(function(e,idx){
            const count=Math.max(5,Math.round(19*Math.cos(Math.min(82,Math.abs(e))*Math.PI/180)));
            const len=R*(1-0.30*Math.max(0,(e-56)/34));
            const ci=idx<3?3:(idx<6?2:(idx<9?1:0));
            addRing({count:count,azOffset:idx*golden,elevStart:e,opacity:0.98,
                emissive:pal[ci][0],emissiveInt:0.16,shininess:64,specular:0xfff0e4,
                bumpMap:PETAL_BUMP_SILK,bumpScale:0.018,
                rimStr:0.42,rimPow:2.5,rimColor:0xffe4cc,
                texture:tex[ci],twistAmt:0.20,jitter:0.07,flutter:0.52,
                geo:{len:len,maxWidth:0.42,curl:0.48,cup:1.22,fold:1.95,tipPinch:0.60,
                     widthPow:0.96,segU:34,segV:18}});
        });
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        // Sculpted honeycomb crown bud nested neatly at the apex
        const budMat=track(new THREE.MeshPhongMaterial({color:0xd8746a,emissive:0x782820,emissiveIntensity:0.30,shininess:70}));
        const bud=new THREE.Mesh(track(new THREE.SphereGeometry(0.18,16,14)), budMat);
        bud.position.y=0.14; bud.scale.y=0.78; coreGroup.add(bud);
        addInnerSparkles(640,1.1,0.8,0xffd2a8);
        addDewdrops(12, 0.7, 1.55, 0.2, 1.1);
        simpleStem(0.5,3.2);
    }

    function buildOrchid(){
        // Phalaenopsis moth-orchid spray: hero blossom with tiger-spotted magenta lip,
        // golden crest, plus a companion secondary blossom and buds along the arching spike.
        const sepTex = track(makePetalTexture({base:'#f4c4df',mid:'#fbe2f0',tip:'#fff9fc',
            stripes:{rgb:'200,52,136',count:7,alpha:0.20,len:0.72}, mottle:0.03}));
        const petTex = track(makePetalTexture({base:'#f6cae4',mid:'#fdeaf4',tip:'#fffcfd',
            stripes:{rgb:'205,48,136',count:11,alpha:0.18,len:0.66}, mottle:0.03,
            basalFlare:{rgb:'190,34,116', alpha:0.26, reach:0.28}}));
        const lipTex = track(makePetalTexture({base:'#8c0a4a',mid:'#d0247a',tip:'#f46cb4',
            stripes:{rgb:'255,210,80',count:5,alpha:0.32,len:0.42},
            freckles:34, freckleRGB:'90,4,46', mottle:0.05}));

        function place(azDeg, elevDeg, geoCfg, texture, opacity, twistZ){
            const azimuthGroup=new THREE.Group(); azimuthGroup.rotation.y=azDeg*Math.PI/180;
            const elevationGroup=new THREE.Group(); elevationGroup.rotation.x=-elevDeg*Math.PI/180;
            const mat=track(applyPetalSheen(new THREE.MeshPhongMaterial({map:texture,
                emissive:new THREE.Color('#e884b8'),emissiveIntensity:0.14,shininess:105,
                bumpMap:PETAL_BUMP_SILK,bumpScale:0.017,
                specular:0xffe8f4,transparent:true,opacity:opacity,side:THREE.DoubleSide}), 0.38, 2.5, 0xffd8ee));
            const mesh=new THREE.Mesh(track(createPetalGeometry(geoCfg)),mat);
            if(twistZ) mesh.rotation.z=twistZ;
            mesh.castShadow=true; mesh.receiveShadow=true;
            elevationGroup.add(mesh); azimuthGroup.add(elevationGroup); flowerGroup.add(azimuthGroup);
            petalItems.push({group:elevationGroup,baseElevation:-elevDeg*Math.PI/180,
                windOffset:Math.random()*Math.PI*2,azimuthGroup:azimuthGroup,
                bloomOffset:azDeg*Math.PI/180,twist:false,flutter:1,ringPhase:ringCounter});
            ringCounter++;
        }
        place(0,  20,{len:2.55,maxWidth:1.05,curl:0.32,tipPinch:0.38,widthPow:0.74,cup:0.32},sepTex,0.96);
        place(140,16,{len:2.45,maxWidth:0.98,curl:0.30,tipPinch:0.38,widthPow:0.74,cup:0.32},sepTex,0.96);
        place(220,16,{len:2.45,maxWidth:0.98,curl:0.30,tipPinch:0.38,widthPow:0.74,cup:0.32},sepTex,0.96);
        place(75, 14,{len:2.35,maxWidth:2.78,curl:0.34,widthPow:0.44,cup:0.28,ruffle:0.14},petTex,0.97);
        place(285,14,{len:2.35,maxWidth:2.78,curl:0.34,widthPow:0.44,cup:0.28,ruffle:0.14},petTex,0.97);
        place(180,6, {len:1.30,maxWidth:0.78,curl:0.52,tipPinch:0.32,widthPow:0.68,cup:-0.52},lipTex,0.98);
        place(158,16,{len:0.74,maxWidth:0.52,curl:1.42,widthPow:0.58,cup:-0.82},lipTex,0.98);
        place(202,16,{len:0.74,maxWidth:0.52,curl:1.42,widthPow:0.58,cup:-0.82},lipTex,0.98);

        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        const col=new THREE.Mesh(track(new THREE.SphereGeometry(0.115,16,16)),
            track(new THREE.MeshPhongMaterial({color:0xfff6fb,emissive:0xcc6699,emissiveIntensity:0.28,shininess:130})));
        col.scale.set(1,1,1.95); col.position.set(0,0.16,0.26); col.rotation.x=0.5; coreGroup.add(col);
        const dMat=track(new THREE.MeshPhongMaterial({color:0xffd44d,emissive:0xd48a00,emissiveIntensity:0.68,shininess:120}));
        const dGeo=track(new THREE.SphereGeometry(0.048,10,10));
        [[0.075,0.10,0.44],[-0.075,0.10,0.44],[0,0.08,0.52]].forEach(function(p){
            const d=new THREE.Mesh(dGeo,dMat); d.position.set(p[0],p[1],p[2]); coreGroup.add(d);});
        const tMat=track(new THREE.MeshPhongMaterial({color:0xd42a80,emissive:0x66103c}));
        for(let s=-1;s<=1;s+=2){
            const cur=new THREE.QuadraticBezierCurve3(
                new THREE.Vector3(0.04*s,0.05,1.15),
                new THREE.Vector3(0.24*s,0.24,1.54),
                new THREE.Vector3(0.11*s,0.04,1.78));
            coreGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(cur,18,0.013,6,false)),tMat));
        }
        addInnerSparkles(540,1.1,0.7,0xffb8dd);
        addDewdrops(8, 0.7, 1.9, 0.1, 0.55);

        const orchCurve=addStem({points:[[0,0,0],[-0.5,-1.0,0.1],[-0.4,-2.2,0.05],[-0.6,-3.5,0]],radius:0.046,
            leaves:[{t:0.74,angle:1.35,len:2.35,width:0.95,tilt:-1.12},{t:0.84,angle:4.55,len:2.15,width:0.88,tilt:-1.18}]});

        // Companion miniature orchid blooming further down the arching spray
        const mini=new THREE.Group();
        const mp=orchCurve.getPoint(0.24);
        mini.position.copy(mp).add(new THREE.Vector3(-0.62, -0.04, 0.36));
        mini.rotation.set(0.45, -0.75, 0.22); mini.scale.setScalar(0.42);
        const miniPed=new THREE.CatmullRomCurve3([mp, mp.clone().lerp(mini.position, 0.5).add(new THREE.Vector3(0,0.08,0)), mini.position]);
        flowerGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(miniPed, 10, 0.018, 6, false)), stemMat));
        const miniMat=track(applyPetalSheen(new THREE.MeshPhongMaterial({
            map:petTex, emissive:0xd874a8, emissiveIntensity:0.16, shininess:100, side:THREE.DoubleSide
        }), 0.36, 2.5, 0xffd8ee));
        const miniWingG=track(createPetalGeometry({len:2.1,maxWidth:2.3,curl:0.35,widthPow:0.46,cup:0.3,segU:24,segV:16}));
        const miniSepG=track(createPetalGeometry({len:2.2,maxWidth:0.95,curl:0.3,widthPow:0.75,cup:0.3,segU:22,segV:12}));
        [[0,miniSepG],[140,miniSepG],[220,miniSepG],[75,miniWingG],[285,miniWingG]].forEach(function(e){
            const g=new THREE.Group(); g.rotation.y=e[0]*Math.PI/180;
            const m=new THREE.Mesh(e[1], miniMat); m.rotation.x=-0.26; g.add(m); mini.add(g);
        });
        const miniLip=new THREE.Mesh(track(createPetalGeometry({len:1.1,maxWidth:0.7,curl:0.5,cup:-0.5,segU:18,segV:10})),
            track(new THREE.MeshPhongMaterial({map:lipTex,emissive:0xa0185c,emissiveIntensity:0.22,side:THREE.DoubleSide})));
        miniLip.rotation.y=Math.PI; miniLip.rotation.x=-0.12; mini.add(miniLip);
        flowerGroup.add(mini);

        // two dainty unopened orchid buds along the arching spike
        const budMat=track(new THREE.MeshPhongMaterial({color:0xf6d0e4,emissive:0xa64878,emissiveIntensity:0.22,shininess:110}));
        const budGeo=track(new THREE.SphereGeometry(0.115,14,12));
        [[0.38,0.28,0.22,1.0],[0.52,-0.22,0.18,0.76]].forEach(function(b){
            const bp=orchCurve.getPoint(b[0]);
            const ped=new THREE.CatmullRomCurve3([bp, bp.clone().add(new THREE.Vector3(b[1]*0.6,0.08,b[2]*0.6)), bp.clone().add(new THREE.Vector3(b[1],0.12,b[2]))]);
            flowerGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(ped,10,0.016,6,false)),stemMat));
            const bm=new THREE.Mesh(budGeo,budMat);
            bm.position.copy(ped.getPoint(1)); bm.scale.set(b[3]*0.85,b[3]*1.35,b[3]*0.85);
            bm.rotation.z=-b[1]*1.8; flowerGroup.add(bm);
        });
    }

    function buildLotus(){
        // Sacred Nelumbo nucifera: creamy jade-ivory base rising to luminous
        // rose-magenta tips, recessed seed pod, golden anther crown, dual
        // floating lily pads, and concentric pulsing moonlight water ripples.
        const pal=[
            ['#f8f4e2','#ffc4d8','#ee5b8e'],
            ['#faf6e8','#ffcee0','#f26c9a'],
            ['#fdfaf0','#ffdce8','#f682ac']];
        const tex=pal.map(function(p){return track(makePetalTexture({
            base:p[0], mid:p[1], tip:p[2], midStop:0.54,
            parallelVeins:true, vein:'rgba(220,76,128,0.14)',
            midrib:'rgba(255,140,180,0.26)', mottle:0.025
        }));});
        const rings=[
            {count:7, len:3.45, wd:1.22, elev:78, ci:0, cup:0.95},
            {count:8, len:3.12, wd:1.12, elev:66, ci:0, cup:1.05},
            {count:9, len:2.76, wd:1.02, elev:54, ci:1, cup:1.15},
            {count:10,len:2.36, wd:0.92, elev:42, ci:1, cup:1.25},
            {count:10,len:1.92, wd:0.82, elev:30, ci:2, cup:1.35},
            {count:9, len:1.42, wd:0.68, elev:20, ci:2, cup:1.45}];
        rings.forEach(function(r,idx){
            addRing({
                count:r.count, azOffset:idx*0.44, elevStart:r.elev, opacity:0.96,
                emissive:pal[r.ci][2], emissiveInt:0.15, shininess:112, specular:0xfff2f6,
                bumpMap:PETAL_BUMP_TULIP, bumpScale:0.015,
                rimStr:0.44, rimPow:2.4, rimColor:0xffd8ea,
                texture:tex[r.ci], twistAmt:0.26, jitter:0.10, flutter:0.75,
                geo:{len:r.len,maxWidth:r.wd,curl:0.34,ruffle:0.08,cup:r.cup,keel:0.35,widthPow:0.82,tipPinch:0.48}
            });
        });
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        // Sculpted golden lotus seed pod with recessed sockets & glossy seeds
        const pod=new THREE.Mesh(track(new THREE.CylinderGeometry(0.45,0.28,0.34,30)),
            track(new THREE.MeshPhongMaterial({color:0xd8c84e,emissive:0x94821a,emissiveIntensity:0.34,shininess:65})));
        pod.position.y=0.22; coreGroup.add(pod);
        const sockMat=track(new THREE.MeshPhongMaterial({color:0x4a3d12,emissive:0x1a1404}));
        const seedMat=track(new THREE.MeshPhongMaterial({color:0x7c6420,emissive:0x3c2c0a,shininess:110,specular:0xffe490}));
        const sockGeo=track(new THREE.CylinderGeometry(0.055,0.045,0.03,10));
        const seedGeo=track(new THREE.SphereGeometry(0.042,10,10));
        for(let i=0;i<19;i++){
            const a=i*2.39996, rr=i===0?0:0.10+Math.sqrt(i/19)*0.27;
            const sk=new THREE.Mesh(sockGeo, sockMat);
            sk.position.set(Math.cos(a)*rr, 0.385, Math.sin(a)*rr); coreGroup.add(sk);
            const s=new THREE.Mesh(seedGeo, seedMat);
            s.position.set(Math.cos(a)*rr, 0.398, Math.sin(a)*rr); s.scale.y=0.8; coreGroup.add(s);
        }
        // Double crown of arching golden filaments + club-shaped anthers
        const fGeo=track(new THREE.CylinderGeometry(0.008,0.013,0.56,5));
        const anGeo=track(new THREE.SphereGeometry(0.028,8,8)); anGeo.scale(0.8, 1.9, 0.8);
        const fMat=track(new THREE.MeshPhongMaterial({color:0xffeb84,emissive:0xd48e1a,emissiveIntensity:0.55}));
        const anMat=track(new THREE.MeshPhongMaterial({color:0xffe04a,emissive:0xff9c14,emissiveIntensity:0.85,shininess:120}));
        const stPts=[];
        for(let i=0;i<84;i++){
            const a=(i/84)*Math.PI*2 + (i%2)*0.04, rr=0.49+(i%2)*0.11+Math.random()*0.07;
            const dx=Math.cos(a), dz=Math.sin(a);
            stPts.push({x:dx*rr, z:dz*rr, a:a, ax:dx*(rr+0.12), az:dz*(rr+0.12), ay:0.48+(i%2)*0.07, phase:Math.random()*6.28});
        }
        addInstanced(fGeo, fMat, 84, function(d,i){
            const s=stPts[i]; d.position.set(s.x, 0.25, s.z);
            d.rotation.set(Math.sin(s.a)*0.48, 0, -Math.cos(s.a)*0.48);
        });
        const lAnth=addInstanced(anGeo, anMat, 84, function(d,i){
            const s=stPts[i]; d.position.set(s.ax, s.ay, s.az);
        });
        for(let i=0;i<84;i++){
            const s=stPts[i];
            instItems.push({inst:lAnth, index:i, x:s.ax, z:s.az, baseY:s.ay, phase:s.phase, sway:0.025});
        }

        addInnerSparkles(840,1.4,1.0,0xffe49c);
        addDewdrops(14, 0.7, 2.2, 0.22, 0.85);

        // Dual floating emerald lily pads with radial veins + hydrophobic water beads
        const padCv=document.createElement('canvas'); padCv.width=padCv.height=256;
        const px=padCv.getContext('2d');
        const pg=px.createRadialGradient(128,128,8,128,128,124);
        pg.addColorStop(0,'#32704b'); pg.addColorStop(0.62,'#1e4e34'); pg.addColorStop(0.93,'#143624'); pg.addColorStop(1,'#4a8860');
        px.fillStyle=pg; px.fillRect(0,0,256,256);
        px.strokeStyle='rgba(165,232,185,0.26)'; px.lineWidth=1.5;
        for(let i=0;i<20;i++){
            const a=(i/20)*Math.PI*2;
            px.beginPath(); px.moveTo(128,128); px.lineTo(128+Math.cos(a)*122,128+Math.sin(a)*122); px.stroke();
        }
        const padTex=track(new THREE.CanvasTexture(padCv)); padTex.encoding=THREE.sRGBEncoding;
        const padMat=track(applyPetalSheen(new THREE.MeshPhongMaterial({
            map:padTex, color:0xe0f8ea, emissive:0x0a2418, bumpMap:LEAF_BUMP, bumpScale:0.016,
            shininess:60, specular:0x92d4b4, side:THREE.DoubleSide, transparent:true, opacity:0.95
        }), 0.26, 2.7, 0x90f0d0));
        const padGeo=track(new THREE.CircleGeometry(2.75, 48, 0.16, Math.PI*2 - 0.32));
        padGeo.rotateX(-Math.PI/2);
        const padMesh=new THREE.Mesh(padGeo, padMat);
        padMesh.position.set(0.18, -0.54, -0.10); padMesh.receiveShadow=true; flowerGroup.add(padMesh);
        // Smaller overlapping companion lily pad
        const pad2Geo=track(new THREE.CircleGeometry(1.55, 36, 2.4, Math.PI*2 - 0.35));
        pad2Geo.rotateX(-Math.PI/2);
        const pad2=new THREE.Mesh(pad2Geo, padMat);
        pad2.position.set(-2.25, -0.58, 1.35); pad2.receiveShadow=true; flowerGroup.add(pad2);
        // Glistening mercury-like water beads resting on the lily pad
        for(let i=0;i<7;i++){
            const a=i*0.9+0.4, r=1.45+Math.random()*0.95;
            const bd=new THREE.Mesh(dewGeo, dewMat);
            bd.position.set(0.18+Math.cos(a)*r, -0.51, -0.10+Math.sin(a)*r);
            bd.scale.set(1.3, 0.62, 1.3);
            flowerGroup.add(bd);
        }
        // Concentric shimmering moonlight water ripples
        [2.88, 3.32, 3.82].forEach(function(rr, idx){
            const ripGeo=track(new THREE.RingGeometry(rr, rr+0.08, 64)); ripGeo.rotateX(-Math.PI/2);
            const ripMesh=new THREE.Mesh(ripGeo, track(new THREE.MeshBasicMaterial({
                color:0x88ebd2, transparent:true, opacity:0.24 - idx*0.06,
                side:THREE.DoubleSide, depthWrite:false, blending:THREE.AdditiveBlending
            })));
            ripMesh.position.set(0.18, -0.57, -0.10);
            flowerGroup.add(ripMesh);
            coreItems.push({type:'pulseRing', mesh:ripMesh, phase:idx*1.9});
        });
        addCalyx(-0.12, 1.15, stemMat, leafMat);
    }

    function buildCherry(){
        // Weeping sakura bough: five notched gossamer petals with a deep carmine
        // basal star eye, gnarled lenticel branch, two companion mini-blossoms,
        // three plump buds, and a gentle drift of falling sakura petals.
        const tex=track(makePetalTexture({
            base:'#e6508a', mid:'#ffd0e2', tip:'#fff9fc', midStop:0.30, mottle:0.03,
            vein:'rgba(218,74,126,0.12)', basalFlare:{rgb:'195,28,88', alpha:0.52, reach:0.28}
        }));
        addRing({
            count:5, elevStart:26, opacity:0.97, emissive:'#ff8fb5', emissiveInt:0.20,
            shininess:96, specular:0xfff4f8, bumpMap:PETAL_BUMP_SILK, bumpScale:0.015,
            rimStr:0.48, rimPow:2.3, rimColor:0xffe4f0,
            texture:tex, twist:false, jitter:0.08, flutter:1.3,
            geo:{len:2.75,maxWidth:2.10,curl:0.36,cup:0.52,widthPow:0.48,notch:0.17,ruffle:0.07}
        });
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        coreGroup.add(new THREE.Mesh(track(new THREE.SphereGeometry(0.095,14,14)),
            track(new THREE.MeshPhongMaterial({color:0xc2255c,emissive:0x8a1240,emissiveIntensity:0.55}))));
        const fGeo=track(new THREE.CylinderGeometry(0.007,0.011,0.92,5));
        const fMat=track(new THREE.MeshPhongMaterial({color:0xffeef6,emissive:0x884460}));
        const aGeo=track(new THREE.SphereGeometry(0.036,8,8)); aGeo.scale(0.8, 1.35, 0.8);
        const aMat=track(new THREE.MeshPhongMaterial({color:0xffd44d,emissive:0xe08814,emissiveIntensity:0.85}));
        for(let i=0;i<36;i++){
            const a=(i/36)*Math.PI*2 + Math.random()*0.15, rr=0.06+Math.random()*0.22;
            const f=new THREE.Mesh(fGeo,fMat);
            f.position.set(Math.cos(a)*rr,0.44,Math.sin(a)*rr);
            f.rotation.z=-Math.cos(a)*0.38; f.rotation.x=Math.sin(a)*0.38;
            coreGroup.add(f);
            const an=new THREE.Mesh(aGeo,aMat);
            an.position.set(Math.cos(a)*(rr+0.15),0.88,Math.sin(a)*(rr+0.15));
            coreItems.push({mesh:an,phase:Math.random()*Math.PI*2,baseY:0.88,sway:0.03});
            coreGroup.add(an);
        }
        addInnerSparkles(560,1.2,0.9,0xffc8dc);
        addDewdrops(8, 0.7, 1.9, 0.12, 0.55);

        const twCurve=addStem({
            points:[[0,0,0],[0.48,-0.85,0.16],[0.36,-2.05,0.06],[0.85,-3.45,-0.12]],
            radius:0.038, mat:twigMat,
            leaves:[{t:0.38,angle:1.15,len:1.55,width:0.44,tilt:-0.92},{t:0.66,angle:3.85,len:1.35,width:0.38,tilt:-1.0}]
        });

        // Two angled companion sakura mini-blossoms blooming along the gnarled bough
        const miniPetG=track(createPetalGeometry({len:1.15,maxWidth:0.88,curl:0.35,cup:0.5,widthPow:0.5,notch:0.16,segU:20,segV:12}));
        const miniMat=track(applyPetalSheen(new THREE.MeshPhongMaterial({
            map:tex, emissive:0xff8fb5, emissiveIntensity:0.20, shininess:95, side:THREE.DoubleSide, transparent:true, opacity:0.95
        }), 0.44, 2.3, 0xffe4f0));
        [{t:0.24, off:[-0.68,0.18,0.42], rot:[0.62,-0.55,0.3], sc:0.68},
         {t:0.46, off:[0.62,-0.05,-0.34], rot:[0.52,1.15,-0.25], sc:0.54}].forEach(function(mb){
            const bp=twCurve.getPoint(mb.t), tp=bp.clone().add(new THREE.Vector3(mb.off[0],mb.off[1],mb.off[2]));
            flowerGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([bp, tp]), 8, 0.015, 5, false)), twigMat));
            const mg=new THREE.Group(); mg.position.copy(tp); mg.rotation.set(mb.rot[0],mb.rot[1],mb.rot[2]); mg.scale.setScalar(mb.sc);
            for(let p=0;p<5;p++){
                const pg=new THREE.Group(); pg.rotation.y=(p/5)*Math.PI*2;
                const pm=new THREE.Mesh(miniPetG, miniMat); pm.rotation.x=-0.38; pg.add(pm); mg.add(pg);
            }
            const mc=new THREE.Mesh(track(new THREE.SphereGeometry(0.10,10,8)), aMat); mc.position.y=0.14; mg.add(mc);
            flowerGroup.add(mg);
        });

        // Three plump unopened sakura buds off the twig
        const cBudMat=track(new THREE.MeshPhongMaterial({color:0xff9cc0,emissive:0xb83062,emissiveIntensity:0.28,shininess:110}));
        const cBudGeo=track(new THREE.SphereGeometry(0.10,12,10));
        [[0.16,0.34,0.22,0.95],[0.34,-0.30,-0.22,0.88],[0.56,0.28,0.24,0.75]].forEach(function(b){
            const bp=twCurve.getPoint(b[0]);
            const ped=new THREE.CatmullRomCurve3([bp, bp.clone().add(new THREE.Vector3(b[1],0.16,b[2]))]);
            flowerGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(ped,8,0.012,5,false)),twigMat));
            const bm=new THREE.Mesh(cBudGeo,cBudMat);
            bm.position.copy(ped.getPoint(1)); bm.scale.set(b[3]*0.82,b[3]*1.32,b[3]*0.82);
            flowerGroup.add(bm);
        });

        // Localized drift of 16 tiny sakura petals floating down around the branch
        const fallPetG=track(createPetalGeometry({len:0.26,maxWidth:0.20,curl:0.35,cup:0.45,notch:0.16,segU:8,segV:6}));
        for(let i=0;i<16;i++){
            const fp=new THREE.Mesh(fallPetG, miniMat);
            const a=Math.random()*Math.PI*2, r=0.8+Math.random()*2.2;
            const y=-1.4+Math.random()*3.4;
            fp.position.set(Math.cos(a)*r, y, Math.sin(a)*r);
            flowerGroup.add(fp);
            coreItems.push({type:'fall', mesh:fp, x0:Math.cos(a)*r, z0:Math.sin(a)*r, y:y,
                spd:0.26+Math.random()*0.28, phase:Math.random()*6.28, amp:0.35+Math.random()*0.4});
        }
    }

    function buildCereus(){
        // Night-blooming cereus ("Queen of the Night"): crimson-bronze outer spikes,
        // luminous moon-silver star tiers, sweeping crescent cascade of 84 arching
        // ivory stamens, and a glowing 12-ray starburst stigma.
        const spikeTex=track(makePetalTexture({base:'#783820',mid:'#c48a4a',tip:'#f2ddb0',
            mottle:0.04,paleEdge:false,basalFlare:{rgb:'130,32,20',alpha:0.45,reach:0.45}}));
        const whiteTexA=track(makePetalTexture({base:'#e2ecd2',mid:'#f6faec',tip:'#ffffff',mottle:0.02}));
        const whiteTexB=track(makePetalTexture({base:'#edf4df',mid:'#fbfef5',tip:'#ffffff',mottle:0.02}));
        addRing({count:20,elevStart:10,opacity:0.88,emissive:'#9a5828',emissiveInt:0.18,shininess:75,
            texture:spikeTex,twist:false,jitter:0.12,flutter:0.9,rimStr:0.32,rimColor:0xffd4a0,
            geo:{len:3.85,maxWidth:0.26,curl:0.36,recurve:0.55,tipPinch:0.32,widthPow:1.1,segU:36,segV:10}});
        addRing({count:16,azOffset:0.20,elevStart:24,opacity:0.92,emissive:'#cfe4c8',emissiveInt:0.22,shininess:118,
            texture:whiteTexA,twist:false,jitter:0.10,flutter:0.9,rimStr:0.48,rimColor:0xdcf2ff,
            geo:{len:3.40,maxWidth:0.64,curl:0.42,tipPinch:0.35,widthPow:0.95,segU:40,segV:16}});
        addRing({count:14,azOffset:0.44,elevStart:38,opacity:0.95,emissive:'#dcecd8',emissiveInt:0.24,shininess:128,
            texture:whiteTexB,twist:false,jitter:0.10,flutter:0.9,rimStr:0.52,rimColor:0xe2f4ff,
            geo:{len:2.88,maxWidth:0.80,curl:0.46,cup:0.42,tipPinch:0.35,widthPow:0.9}});
        addRing({count:12,azOffset:0.68,elevStart:52,opacity:0.97,emissive:'#e8f4e4',emissiveInt:0.26,shininess:136,
            texture:whiteTexB,twist:false,jitter:0.08,flutter:0.9,rimStr:0.54,rimColor:0xe8f6ff,
            geo:{len:2.28,maxWidth:0.84,curl:0.52,cup:0.62,tipPinch:0.3,widthPow:0.85}});
        addRing({count:10,azOffset:0.94,elevStart:66,opacity:0.98,emissive:'#f2faee',emissiveInt:0.28,shininess:145,
            texture:whiteTexB,twist:false,jitter:0.06,flutter:0.9,rimStr:0.56,rimColor:0xf0faff,
            geo:{len:1.65,maxWidth:0.76,curl:0.56,cup:0.82,tipPinch:0.25,widthPow:0.8}});

        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        // Sweeping crescent fountain of 84 arching ivory stamens
        const fGeo=track(new THREE.CylinderGeometry(0.008,0.012,1.55,5));
        const fMat=track(new THREE.MeshPhongMaterial({color:0xfdfff4,emissive:0xa2b688,emissiveIntensity:0.28}));
        const aGeo=track(new THREE.SphereGeometry(0.032,8,8)); aGeo.scale(0.8, 1.5, 0.8);
        const aMat=track(new THREE.MeshPhongMaterial({color:0xfff6c4,emissive:0xe6cc6a,emissiveIntensity:0.88}));
        const cStam=[];
        for(let i=0;i<84;i++){
            const a=(i/84)*Math.PI*2 + Math.random()*0.12, spread=0.22+Math.random()*0.55;
            const biasX=0.14; // gentle moonward sweep
            cStam.push({
                x:Math.cos(a)*spread*0.62+biasX*0.5, y:0.74, z:Math.sin(a)*spread*0.62,
                rx:Math.sin(a)*spread, rz:-Math.cos(a)*spread+0.12,
                ax:Math.cos(a)*spread*1.16+biasX, ay:1.38+Math.random()*0.18, az:Math.sin(a)*spread*1.16,
                phase:Math.random()*6.28
            });
        }
        addInstanced(fGeo, fMat, 84, function(d,i){
            const s=cStam[i]; d.position.set(s.x,s.y,s.z); d.rotation.set(s.rx,0,s.rz);
        });
        const cAnth=addInstanced(aGeo, aMat, 84, function(d,i){
            const s=cStam[i]; d.position.set(s.ax,s.ay,s.az);
        });
        for(let i=0;i<84;i++){
            const s=cStam[i];
            instItems.push({inst:cAnth,index:i,x:s.ax,z:s.az,baseY:s.ay,phase:s.phase,sway:0.028});
        }
        // Long arching style with a luminous 12-ray starburst stigma
        const styCur=new THREE.QuadraticBezierCurve3(new THREE.Vector3(0,0.1,0),
            new THREE.Vector3(0.08,1.25,0),new THREE.Vector3(0.18,2.18,0.06));
        coreGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(styCur,22,0.030,8,false)),
            track(new THREE.MeshPhongMaterial({color:0xfefff6,emissive:0xb4c694,emissiveIntensity:0.35}))));
        const stMat=track(new THREE.MeshPhongMaterial({color:0xffffea,emissive:0xf6eea4,emissiveIntensity:0.95,shininess:140}));
        const stGeo=track(new THREE.SphereGeometry(0.044,10,10));
        const tp=styCur.getPoint(1);
        for(let i=0;i<12;i++){
            const a=(i/12)*Math.PI*2;
            const l=new THREE.Mesh(stGeo,stMat); l.scale.set(0.85,0.85,2.7);
            l.position.set(tp.x+Math.cos(a)*0.16,tp.y+0.02,tp.z+Math.sin(a)*0.16);
            l.rotation.y=-a; coreGroup.add(l);
        }
        addInnerSparkles(960,1.8,1.6,0xf0ffe4);
        addDewdrops(10, 0.8, 2.2, 0.25, 0.9);
        addStem({points:[[0,0,0],[0.15,-1.1,0.05],[0.05,-2.3,0],[0.2,-3.5,-0.05]],radius:0.062});
    }

    function buildDicentra(){
        // bleeding heart: an arching stem with a row of pendant pink hearts
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        const arch=new THREE.CatmullRomCurve3([
            new THREE.Vector3(-2.6,-0.9,0),new THREE.Vector3(-1.6,0.7,0.1),
            new THREE.Vector3(0,1.45,0),new THREE.Vector3(1.6,1.1,-0.1),
            new THREE.Vector3(2.7,0.4,0)]);
        const archMesh=new THREE.Mesh(track(new THREE.TubeGeometry(arch,48,0.035,8,false)),stemMat);
        archMesh.castShadow=true; coreGroup.add(archMesh);
        // leaves near the base of the arch
        [[0.06,0.9,2.0,0.8],[0.14,2.6,1.7,0.7]].forEach(function(L){
            const lg=track(createPetalGeometry({len:L[2],maxWidth:L[3],curl:0.3,fold:0.45,tipPinch:0.55,widthPow:0.75,segU:24,segV:14}));
            const leaf=new THREE.Mesh(lg,leafMat);
            leaf.position.copy(arch.getPoint(L[0]));
            leaf.rotation.y=L[1]; leaf.rotation.x=0.9; leaf.castShadow=true;
            coreGroup.add(leaf);
        });
        const heartTex=track(makePetalTexture({base:'#fff4f8',mid:'#ff86ae',tip:'#d83a72',midStop:0.48,mottle:0.04}));
        const pinkMat=track(applyPetalSheen(new THREE.MeshPhongMaterial({map:heartTex,color:0xffffff,
            emissive:0xa8305c,emissiveIntensity:0.22,bumpMap:PETAL_BUMP_SILK,bumpScale:0.012,
            shininess:125,specular:0xfff0f5}), 0.36, 2.4, 0xffd0e2));
        const whiteMat=track(applyPetalSheen(new THREE.MeshPhongMaterial({color:0xfff6f8,
            emissive:0xcc99aa,emissiveIntensity:0.18,shininess:135}), 0.3, 2.4));
        const lobeGeo=track(new THREE.SphereGeometry(0.24,18,18));
        const coneGeo=track(new THREE.ConeGeometry(0.215,0.36,16));
        const dropGeo=track(new THREE.SphereGeometry(0.075,12,12));
        const wingGeo=track(new THREE.ConeGeometry(0.05,0.17,10));
        const pedGeo=track(new THREE.CylinderGeometry(0.012,0.012,0.22,5));

        const ts=[0.24,0.37,0.50,0.63,0.75,0.86,0.96];
        const glowDropMat=track(new THREE.MeshPhongMaterial({
            color:0xffffff, emissive:0xffd0e6, emissiveIntensity:0.55, shininess:160
        }));
        ts.forEach(function(t,idx){
            const p=arch.getPoint(t);
            const s=1.10-idx*0.125;
            const hang=new THREE.Group(); hang.position.copy(p); coreGroup.add(hang);
            const ped=new THREE.Mesh(pedGeo,stemMat); ped.position.y=-0.11; hang.add(ped);
            const heart=new THREE.Group(); heart.position.y=-0.25-0.32*s; heart.scale.setScalar(s); hang.add(heart);
            const lL=new THREE.Mesh(lobeGeo,pinkMat); lL.position.set(-0.135,0.10,0); lL.scale.set(1,1.14,0.72); heart.add(lL);
            const lR=new THREE.Mesh(lobeGeo,pinkMat); lR.position.set(0.135,0.10,0); lR.scale.set(1,1.14,0.72); heart.add(lR);
            const body=new THREE.Mesh(coneGeo,pinkMat); body.rotation.x=Math.PI; body.position.y=-0.14; body.scale.z=0.72; heart.add(body);
            if(idx<6){
                const drop=new THREE.Mesh(dropGeo, idx<4 ? glowDropMat : whiteMat);
                drop.scale.set(1,1.95,1); drop.position.y=-0.43; heart.add(drop);
                for(let sgn=-1;sgn<=1;sgn+=2){
                    const wg=new THREE.Mesh(wingGeo,whiteMat);
                    wg.position.set(0.08*sgn,-0.33,0);
                    wg.rotation.z=sgn*2.45; heart.add(wg);
                }
            }
            heart.traverse(function(m){ if(m.isMesh){ m.castShadow=true; } });
            coreItems.push({type:'pend',group:hang,phase:idx*0.85,amp:0.10+idx*0.018});
        });
        addInnerSparkles(760,4.2,1.9,0xffb4ce);
    }

    function buildTulip(){
        // Heirloom Rembrandt flame-goblet Tulipa gesneriana:
        // six waxy satin monocot tepals with a velvety midnight-plum basal star
        // ringed in molten gold, feathered crimson-and-amber flames, a 3-lobed
        // chartreuse crest stigma, six black-and-gold anthers, and glaucous
        // blue-green clasping leaves.
        const texOut=track(makePetalTexture({
            base:'#f2ad26', mid:'#d62e18', tip:'#941016', midStop:0.38,
            parallelVeins:true, vein:'rgba(255,224,158,0.11)',
            midrib:'rgba(255,216,136,0.32)', mottle:0.04, paleEdge:false,
            tulipHeart:{blotch:true}
        }));
        const texIn=track(makePetalTexture({
            base:'#f8c242', mid:'#e23c1e', tip:'#a8161a', midStop:0.42,
            parallelVeins:true, vein:'rgba(255,232,174,0.12)',
            midrib:'rgba(255,228,160,0.38)', mottle:0.04, paleEdge:false,
            tulipHeart:{blotch:true}
        }));

        // Six smooth, deeply spoon-cupped, keeled segments (3 outer tepals + 3 inner tepals)
        // standing just past vertical so they curve into a classic hand-blown goblet.
        addRing({
            count:3, elevStart:105, opacity:0.98,
            emissive:'#b82812', emissiveInt:0.15, shininess:175, specular:0xffe6c8,
            bumpMap:PETAL_BUMP_TULIP, bumpScale:0.015,
            rimStr:0.44, rimPow:2.4, rimColor:0xffc672,
            texture:texOut, twist:false, jitter:0.025, flutter:0.45,
            geo:{
                len:3.18, maxWidth:1.40, curl:0.62, cup:0.86, fold:0.12, keel:0.55,
                recurve:0, tipPinch:0.05, widthPow:0.56, widthBias:1.40, ruffle:0,
                segU:60, segV:32
            }
        });
        addRing({
            count:3, azOffset:Math.PI/3, elevStart:112, opacity:0.98,
            emissive:'#c23016', emissiveInt:0.17, shininess:185, specular:0xffecd4,
            bumpMap:PETAL_BUMP_TULIP, bumpScale:0.014,
            rimStr:0.48, rimPow:2.3, rimColor:0xffd284,
            texture:texIn, twist:false, jitter:0.025, flutter:0.45,
            geo:{
                len:3.00, maxWidth:1.46, curl:0.68, cup:0.94, fold:0.13, keel:0.42,
                recurve:0, tipPinch:0.04, widthPow:0.54, widthBias:1.45, ruffle:0,
                segU:60, segV:32
            }
        });

        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);

        // Warm ember glow tucked down inside the goblet heart
        const cupGlow=new THREE.PointLight(0xffb44c, 0.85, 3.4);
        cupGlow.position.set(0, 0.72, 0);
        coreGroup.add(cupGlow);

        // Sculpted 3-fluted pale-chartreuse ovary + ruffled 3-lobed crest stigma
        const ovMat=track(new THREE.MeshPhongMaterial({
            color:0xcfe484, emissive:0x4a6618, emissiveIntensity:0.28, shininess:75, specular:0xf4ffd0
        }));
        const stigMat=track(new THREE.MeshPhongMaterial({
            color:0xf2f4ba, emissive:0x6e8424, emissiveIntensity:0.32, shininess:95, specular:0xffffff
        }));
        const ovCore=new THREE.Mesh(track(new THREE.CylinderGeometry(0.062, 0.115, 0.74, 12)), ovMat);
        ovCore.position.y=0.40; coreGroup.add(ovCore);
        const ridgeGeo=track(new THREE.CylinderGeometry(0.036, 0.056, 0.72, 10));
        const lobeGeo=track(new THREE.SphereGeometry(0.072, 14, 12));
        for(let i=0;i<3;i++){
            const a=(i/3)*Math.PI*2 + Math.PI/6;
            const dx=Math.cos(a), dz=Math.sin(a);
            const rdg=new THREE.Mesh(ridgeGeo, ovMat);
            rdg.position.set(dx*0.052, 0.40, dz*0.052);
            coreGroup.add(rdg);
            // flared ruffled crest lobe
            const lb=new THREE.Mesh(lobeGeo, stigMat);
            lb.position.set(dx*0.088, 0.78, dz*0.088);
            lb.scale.set(1.35, 0.52, 0.92);
            lb.rotation.y=-a; lb.rotation.z=-0.22;
            coreGroup.add(lb);
        }

        // Six tapered arching filaments carrying elongated velvety-black anthers
        // dusted with a fine golden pollen seam along their edges
        const filMat=track(new THREE.MeshPhongMaterial({color:0x2b1814, emissive:0x140806, shininess:65}));
        const anthMat=track(new THREE.MeshPhongMaterial({
            color:0x170b1e, emissive:0x12061c, emissiveIntensity:0.35, shininess:115, specular:0x886699
        }));
        const polMat=track(new THREE.MeshPhongMaterial({
            color:0xffd452, emissive:0xd48a14, emissiveIntensity:0.65, shininess:90
        }));
        const filGeo=track(new THREE.CylinderGeometry(0.013, 0.032, 0.56, 8));
        const anthLobeGeo=track(new THREE.SphereGeometry(0.032, 10, 10));
        anthLobeGeo.scale(0.82, 3.4, 0.72);
        const polSeamGeo=track(new THREE.CylinderGeometry(0.008, 0.008, 0.19, 6));
        for(let i=0;i<6;i++){
            const a=(i/6)*Math.PI*2, dx=Math.cos(a), dz=Math.sin(a);
            const fil=new THREE.Mesh(filGeo, filMat);
            fil.position.set(dx*0.17, 0.34, dz*0.17);
            fil.rotation.z=-dx*0.18; fil.rotation.x=dz*0.18;
            coreGroup.add(fil);

            const anthGrp=new THREE.Group();
            anthGrp.position.set(dx*0.23, 0.68, dz*0.23);
            anthGrp.rotation.y=-a;
            anthGrp.rotation.z=-0.16;
            const lobeA=new THREE.Mesh(anthLobeGeo, anthMat); lobeA.position.z= 0.018; anthGrp.add(lobeA);
            const lobeB=new THREE.Mesh(anthLobeGeo, anthMat); lobeB.position.z=-0.018; anthGrp.add(lobeB);
            const seam=new THREE.Mesh(polSeamGeo, polMat); seam.position.x=0.022; anthGrp.add(seam);
            coreGroup.add(anthGrp);
            coreItems.push({mesh:anthGrp, phase:i*1.05, baseY:0.68, sway:0.012});
        }

        addInnerSparkles(260, 0.85, 0.9, 0xffd278);
        addDewdrops(10, 0.55, 1.25, 1.25, 2.35);

        // Smooth swollen pale-lime receptacle collar (tulips have no sepal calyx)
        const collarProf=[[0.072,-0.28],[0.095,-0.16],[0.155,-0.06],[0.18,0.01],[0.14,0.04]]
            .map(function(p){ return new THREE.Vector2(p[0], p[1]); });
        // Glaucous silvery-sage blue-green tulip stem & parallel-veined clasping leaves
        const glaucousTex=(function(){
            const cw=256, ch=512, c=document.createElement('canvas'); c.width=cw; c.height=ch;
            const x=c.getContext('2d');
            const g=x.createLinearGradient(0, ch, 0, 0);
            g.addColorStop(0.00, '#2a4c3c');
            g.addColorStop(0.45, '#3f6e5b');
            g.addColorStop(0.85, '#558774');
            g.addColorStop(1.00, '#6e9e8a');
            x.fillStyle=g; x.fillRect(0, 0, cw, ch);
            // fine parallel monocot leaf veins
            for(let i=1;i<24;i++){
                const vx=(i/24)*cw;
                x.strokeStyle=i%2 ? 'rgba(195,232,216,0.16)' : 'rgba(20,48,38,0.14)';
                x.lineWidth=1.1;
                x.beginPath();
                x.moveTo(cw*0.5 + (vx-cw*0.5)*0.45, ch);
                x.quadraticCurveTo(vx, ch*0.5, cw*0.5 + (vx-cw*0.5)*0.32, 0);
                x.stroke();
            }
            // waxy glaucous edge bloom
            const eg=x.createLinearGradient(0, 0, cw, 0);
            eg.addColorStop(0.0,'rgba(210,242,230,0.22)'); eg.addColorStop(0.14,'rgba(210,242,230,0)');
            eg.addColorStop(0.86,'rgba(210,242,230,0)');   eg.addColorStop(1.0,'rgba(210,242,230,0.22)');
            x.fillStyle=eg; x.fillRect(0, 0, cw, ch);
            const t=new THREE.CanvasTexture(c); t.anisotropy=4; t.encoding=THREE.sRGBEncoding; return t;
        })();
        track(glaucousTex);
        const tStemMat=track(new THREE.MeshPhongMaterial({
            map:stemTex, color:0xb8dec8, emissive:0x0f2218,
            bumpMap:stemTex, bumpScale:0.012, shininess:55, specular:0x9cc8b4
        }));
        const tLeafMat=track(applyPetalSheen(new THREE.MeshPhongMaterial({
            map:glaucousTex, color:0xe6faf0, emissive:0x122820,
            bumpMap:PETAL_BUMP_TULIP, bumpScale:0.016,
            shininess:64, specular:0xb2d8c8, side:THREE.DoubleSide
        }), 0.30, 2.7, 0xb8ead8));

        const collar=new THREE.Mesh(track(new THREE.LatheGeometry(collarProf, 20)), tStemMat);
        collar.castShadow=true; flowerGroup.add(collar);

        const tCurve=addStem({
            points:[[0,0.0,0],[0.03,-1.25,0.02],[-0.04,-2.45,-0.02],[0,-3.65,0]],
            radius:0.078, mat:tStemMat, leafMat:tLeafMat, calyx:false, leaves:[]
        });
        // Three broad, undulating, glaucous blue-green clasping tulip leaves rising up the stem
        const tLeaves=[
            {t:0.50, angle:0.75, len:3.25, width:0.98, tilt:-0.50, curl:0.46, cup:0.72, ruffle:0.18, droop:0.24},
            {t:0.66, angle:3.70, len:2.95, width:0.88, tilt:-0.58, curl:0.42, cup:0.66, ruffle:0.15, droop:0.28},
            {t:0.78, angle:5.35, len:2.40, width:0.74, tilt:-0.66, curl:0.38, cup:0.60, ruffle:0.12, droop:0.30}
        ];
        tLeaves.forEach(function(L){
            const lg=track(createPetalGeometry({
                len:L.len, maxWidth:L.width, curl:L.curl, cup:L.cup, fold:0.24,
                ruffle:L.ruffle, droop:L.droop, tipPinch:0.68, widthPow:0.74, widthBias:0.85,
                segU:36, segV:20
            }));
            const lf=new THREE.Mesh(lg, tLeafMat);
            lf.position.copy(tCurve.getPoint(L.t));
            lf.rotation.y=L.angle;
            lf.rotation.x=-L.tilt;
            lf.castShadow=true; lf.receiveShadow=true;
            flowerGroup.add(lf);
        });
    }

    function buildLily(){
        function lt(a,b,c){return track(makePetalTexture({base:a,mid:b,tip:c,midStop:0.42,
            freckles:60,freckleRGB:'170,20,70',midrib:'rgba(255,240,248,0.5)',mottle:0.03}));}
        addRing({count:3,azOffset:Math.PI/3,elevStart:60,opacity:0.5,emissive:'#ff7c9d',emissiveInt:0.24,
            texture:lt('#ef8ab0','#ffc6da','#fff6f9'),twist:false,jitter:0.06,flutter:1.4,
            geo:{len:3.7,maxWidth:1.45,curl:0.5,ruffle:0.55,recurve:1.05,fold:0.4,widthPow:0.85,tipPinch:0.35}});
        addRing({count:3,azOffset:0,elevStart:50,opacity:0.94,emissive:'#ff5f88',emissiveInt:0.26,
            texture:lt('#e0447a','#ff9ec0','#ffeef4'),twist:false,jitter:0.06,flutter:1.4,
            geo:{len:3.35,maxWidth:1.55,curl:0.45,ruffle:0.6,recurve:0.95,fold:0.45,widthPow:0.85,tipPinch:0.35}});
        addRing({count:3,azOffset:Math.PI/3,elevStart:42,opacity:0.96,emissive:'#ff5580',emissiveInt:0.26,
            texture:lt('#d93a72','#ff8fb5','#ffe9f0'),twist:false,jitter:0.05,flutter:1.4,
            geo:{len:3.05,maxWidth:1.75,curl:0.42,ruffle:0.6,recurve:0.82,fold:0.5,widthPow:0.9,tipPinch:0.3}});
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        const ov=new THREE.Mesh(track(new THREE.SphereGeometry(0.15,20,20)),
            track(new THREE.MeshPhongMaterial({color:0xd6e84a,emissive:0x88aa22,emissiveIntensity:0.4})));
        ov.position.y=0.08; coreGroup.add(ov);
        const fMat=track(new THREE.MeshPhongMaterial({color:0xffe0c0,emissive:0x6b4a2a,shininess:80}));
        const aMat=track(new THREE.MeshPhongMaterial({color:0x9c5a2a,emissive:0xcc6622,emissiveIntensity:0.7}));
        const aGeo=track(new THREE.SphereGeometry(0.07,12,12));
        for(let i=0;i<6;i++){
            const ang=(i/6)*Math.PI*2+Math.PI/6, dx=Math.cos(ang), dz=Math.sin(ang);
            const curve=new THREE.QuadraticBezierCurve3(
                new THREE.Vector3(dx*0.06,0.05,dz*0.06),
                new THREE.Vector3(dx*0.5,0.9,dz*0.5),
                new THREE.Vector3(dx*1.05,1.4,dz*1.05));
            coreGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve,24,0.02,7,false)),fMat));
            const a=new THREE.Mesh(aGeo,aMat); a.scale.set(1,2.5,1);
            const tp=curve.getPoint(1); a.position.copy(tp).add(new THREE.Vector3(dx*0.05,0.06,dz*0.05));
            a.rotation.x=dz*0.5; a.rotation.z=-dx*0.5;
            coreItems.push({mesh:a,phase:Math.random()*Math.PI*2,baseY:a.position.y,sway:0.05,baseRotZ:-dx*0.5});
            coreGroup.add(a);
        }
        const pc2=new THREE.QuadraticBezierCurve3(new THREE.Vector3(0,0.05,0),
            new THREE.Vector3(0.08,1.05,0.04),new THREE.Vector3(0.14,1.75,0.08));
        coreGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(pc2,24,0.03,8,false)),
            track(new THREE.MeshPhongMaterial({color:0xd9f0a0,emissive:0x557722,shininess:90}))));
        const sMat=track(new THREE.MeshPhongMaterial({color:0xff5577,emissive:0xff2244,emissiveIntensity:0.85}));
        const sGeo=track(new THREE.SphereGeometry(0.06,12,12));
        const tip=pc2.getPoint(1);
        for(let i=0;i<3;i++){const a=(i/3)*Math.PI*2;
            const l=new THREE.Mesh(sGeo,sMat);
            l.position.set(tip.x+Math.cos(a)*0.05,tip.y+0.03,tip.z+Math.sin(a)*0.05);
            coreGroup.add(l);}
        addInnerSparkles(820,1.7,1.5,0xffbbaa);
        addDewdrops(10, 0.85, 2.2, 0.25, 0.95);
        simpleStem(0.8,3.9);
    }

    function buildRanunculus(){
        // Clooney peach-apricot French crepe rosette: 13 tightly nested spiral
        // tiers of tissue-thin crinkled petals shifting from warm coral-apricot
        // heart to gossamer champagne-ivory outer skirts.
        const pal=[
            ['#c9442e','#eb7c58','#fdd4be'],
            ['#dc6044','#f49a74','#fee2ce'],
            ['#eb825c','#fab692','#feedde'],
            ['#f49c78','#fccdb0','#fff4ea'],
            ['#f8b496','#fde0cc','#fff9f2']];
        const tex=pal.map(function(p){return track(makePetalTexture({
            base:p[0], mid:p[1], tip:p[2], midStop:0.46, mottle:0.055,
            vein:'rgba(180,62,40,0.10)', basalFlare:{rgb:'190,48,28', alpha:0.32, reach:0.34}
        }));});
        const rings=[
            {count:11,len:2.42,wd:1.58,elev:64,ci:4},{count:11,len:2.20,wd:1.48,elev:57,ci:4},
            {count:12,len:1.98,wd:1.38,elev:50,ci:3},{count:12,len:1.78,wd:1.28,elev:44,ci:3},
            {count:12,len:1.58,wd:1.18,elev:38,ci:2},{count:12,len:1.38,wd:1.08,elev:32,ci:2},
            {count:12,len:1.20,wd:0.96,elev:27,ci:2},{count:11,len:1.02,wd:0.86,elev:22,ci:1},
            {count:11,len:0.86,wd:0.74,elev:18,ci:1},{count:10,len:0.70,wd:0.62,elev:14,ci:0},
            {count:9, len:0.56,wd:0.52,elev:11,ci:0},{count:8, len:0.44,wd:0.42,elev:8, ci:0},
            {count:7, len:0.32,wd:0.34,elev:6, ci:0}];
        rings.forEach(function(r,idx){
            addRing({
                count:r.count, azOffset:idx*2.39996, elevStart:r.elev, opacity:0.98,
                emissive:pal[r.ci][0], emissiveInt:0.14, shininess:34, specular:0xfff0e4,
                bumpMap:PETAL_BUMP_SILK, bumpScale:0.020,
                rimStr:0.40, rimPow:2.5, rimColor:0xffe4cc,
                texture:tex[r.ci], twistAmt:0.18, jitter:0.07, flutter:0.55,
                geo:{
                    len:r.len, maxWidth:r.wd, curl:0.58, cup:0.94,
                    crinkle:0.48 + idx*0.03, scallop:0.045,
                    widthBias:1.22, widthPow:0.44, segU:32, segV:20
                }
            });
        });
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        // Sculpted jade-emerald carpellary dome
        const btn=new THREE.Mesh(track(new THREE.SphereGeometry(0.13,18,16)),
            track(new THREE.MeshPhongMaterial({color:0x78a852,emissive:0x284818,emissiveIntensity:0.42,shininess:65})));
        btn.position.y=0.09; btn.scale.y=0.85; coreGroup.add(btn);
        addInnerSparkles(560,1.0,0.7,0xffdab0);
        addDewdrops(10, 0.7, 1.8, 0.25, 0.95);
        addStem({points:[[0,0.02,0],[0.12,-1.2,0.08],[-0.08,-2.4,-0.05],[0.05,-3.6,0]],radius:0.042,
            leaves:[{t:0.45,angle:1.25,len:1.5,width:0.52,tilt:-1.0},{t:0.68,angle:4.1,len:1.3,width:0.46,tilt:-1.08}]});
    }

    function buildSunflower(){
        // golden ray petals over a dark disc packed with a golden-angle seed spiral
        const petTex=track(makePetalTexture({base:'#c85a08',mid:'#ffbc22',tip:'#ffec7c',midStop:0.38,
            midrib:'rgba(180,82,0,0.38)',mottle:0.04,paleEdge:false,
            basalFlare:{rgb:'150,48,4',alpha:0.46,reach:0.30}}));
        const petTex2=track(makePetalTexture({base:'#b54c04',mid:'#f5aa18',tip:'#ffe066',midStop:0.40,
            midrib:'rgba(160,72,0,0.38)',mottle:0.04,paleEdge:false,
            basalFlare:{rgb:'140,42,4',alpha:0.48,reach:0.32}}));
        const sepTex=track(makePetalTexture({base:'#22441e',mid:'#3a6c34',tip:'#58904c',mottle:0.05,paleEdge:false}));
        addRing({count:21,elevStart:22,opacity:0.98,emissive:'#cc7400',emissiveInt:0.22,shininess:52,
            rimStr:0.42,rimPow:2.4,rimColor:0xffe480,
            texture:petTex,twist:false,jitter:0.08,flutter:0.7,
            geo:{len:2.82,maxWidth:0.68,curl:0.30,fold:0.42,keel:0.35,crinkle:0.24,tipPinch:0.58,widthPow:0.70,segU:36,segV:16}});
        addRing({count:13,azOffset:Math.PI/21,elevStart:12,opacity:0.97,emissive:'#b96600',emissiveInt:0.20,shininess:52,
            rimStr:0.38,rimPow:2.4,rimColor:0xffdc70,
            texture:petTex2,twist:false,jitter:0.08,flutter:0.7,
            geo:{len:2.52,maxWidth:0.62,curl:0.34,fold:0.42,keel:0.32,crinkle:0.22,tipPinch:0.56,widthPow:0.70,segU:36,segV:16}});
        // Green bracts sit *behind* the head: below horizontal so they fringe the
        // underside of the disk rather than spiking up through the rays.
        addRing({count:14,azOffset:0.3,elevStart:-16,opacity:0.9,emissive:'#1a3a16',emissiveInt:0.12,shininess:30,
            texture:sepTex,twist:false,jitter:0.12,flutter:0.5,scale:0.85,
            geo:{len:1.7,maxWidth:0.42,curl:0.3,droop:0.35,tipPinch:0.5,widthPow:0.9,segU:24,segV:10}});
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        // Central disk: a flat, only slightly convex plate rather than a dome.
        const disc=new THREE.Mesh(track(new THREE.SphereGeometry(1.34,48,28)),
            track(new THREE.MeshPhongMaterial({color:0x4a2a10,emissive:0x1c0e04,shininess:18})));
        disc.scale.y=0.17; disc.position.y=0.06; coreGroup.add(disc);

        // Seed spirals: seating every seed one golden angle from the last is what
        // makes the interlocking left- and right-turning families appear on their
        // own -- at this density the dominant parastichies are the 34 / 55 pair.
        // Each seed is elongated and turned along its arm so the spirals read.
        const seedGeo=track(new THREE.SphereGeometry(0.046,8,8));
        const seedMatA=track(new THREE.MeshPhongMaterial({color:0x5c3417,emissive:0x241004,shininess:70}));
        const seedMatB=track(new THREE.MeshPhongMaterial({color:0x8a5a24,emissive:0x35200a,shininess:70}));
        const GA=Math.PI*(3-Math.sqrt(5));           // golden angle, ~137.5 degrees
        // Seed count scales with disk area so the packing density stays constant
        // as the centre grows -- otherwise a bigger disk just looks sparse.
        const SEEDS=580, RMAX=1.26;
        // The two seed tones alternate, so they become two instanced draws rather
        // than 580 meshes. `off` walks every other index to keep the original
        // odd/even colouring and the exact same golden-angle placement.
        function seedPlacer(off){
            return function(d,i){
                const idx=i*2+off;
                const r=RMAX*Math.sqrt((idx+0.5)/SEEDS);   // sqrt keeps the packing even
                const a=idx*GA, rn=r/RMAX;
                d.position.set(Math.cos(a)*r, 0.31-0.15*rn*rn, Math.sin(a)*r);
                d.rotation.y=-a;                           // long axis follows the spiral
                d.scale.set(0.80,0.62,1.40);
            };
        }
        addInstanced(seedGeo,seedMatB,Math.ceil(SEEDS/2), seedPlacer(0));
        addInstanced(seedGeo,seedMatA,Math.floor(SEEDS/2),seedPlacer(1));

        // Disk florets: every "seed" is really a tiny tubular flower. A band of
        // them stands open across the outer disk, which is what gives the centre
        // its velvet texture instead of a bare plate.
        const florGeo=track(new THREE.CylinderGeometry(0.020,0.030,0.10,6));
        const florMat=track(new THREE.MeshPhongMaterial({color:0x7d4c1a,emissive:0x2c1707,shininess:40}));
        addInstanced(florGeo,florMat,190,function(d,i){
            const r=RMAX*Math.sqrt(0.34+0.66*((i+0.5)/190));
            const a=i*GA, rn=r/RMAX;
            d.position.set(Math.cos(a)*r, 0.345-0.15*rn*rn, Math.sin(a)*r);
        });
        const flMat=track(new THREE.MeshPhongMaterial({color:0xffcc44,emissive:0xcc8800,emissiveIntensity:0.6}));
        const flGeo=track(new THREE.SphereGeometry(0.035,8,8));
        // ring of open golden florets right at the disk rim — these bob, so they
        // keep their animation through the instance matrix instead of a Mesh each
        const rimInst=addInstanced(flGeo,flMat,62,function(d,i){
            const a=(i/62)*Math.PI*2;
            d.position.set(Math.cos(a)*1.29,0.22,Math.sin(a)*1.29);
        });
        for(let i=0;i<62;i++){ const a=(i/62)*Math.PI*2;
            instItems.push({inst:rimInst,index:i,x:Math.cos(a)*1.29,z:Math.sin(a)*1.29,
                            baseY:0.22,phase:i*0.4,sway:0.02}); }
        addInnerSparkles(600,2.4,0.8,0xffd870);
        addStem({points:[[0,0.02,0],[0.06,-1.2,0.04],[-0.05,-2.4,0],[0.02,-3.6,0]],radius:0.075,calyx:false,
            leaves:[{t:0.45,angle:1.0,len:2.4,width:1.1,tilt:-0.85},{t:0.65,angle:4.1,len:2.1,width:0.95,tilt:-0.95}]});
    }

    function buildMorningGlory(){
        // Celestial heavenly-blue trumpet: 512x512 velvet cobalt funnel with a
        // razor-crisp 5-pointed white-and-gold celestial star, pleated lobes,
        // spiraling twining vine tendrils, and a tightly twisted parasol bud.
        const tc=document.createElement('canvas'); tc.width=512; tc.height=512;
        const tx=tc.getContext('2d');
        const vg=tx.createLinearGradient(0,512,0,0);          // v=0 throat -> v=1 rim
        vg.addColorStop(0.00,'#fff7b8'); vg.addColorStop(0.18,'#f2f7ff');
        vg.addColorStop(0.45,'#6fa0fa'); vg.addColorStop(0.78,'#3258dc'); vg.addColorStop(1.00,'#223eb8');
        tx.fillStyle=vg; tx.fillRect(0,0,512,512);
        // 5 luminous star rays radiating from the sunlit throat to the rim
        for(let i=0;i<5;i++){
            const cx=512*((i+0.5)/5);
            const rg=tx.createLinearGradient(cx-34,0,cx+34,0);
            rg.addColorStop(0,'rgba(255,255,255,0)');
            rg.addColorStop(0.35,'rgba(230,244,255,0.42)');
            rg.addColorStop(0.50,'rgba(255,255,255,0.82)');
            rg.addColorStop(0.65,'rgba(230,244,255,0.42)');
            rg.addColorStop(1,'rgba(255,255,255,0)');
            tx.fillStyle=rg; tx.fillRect(cx-34,0,68,512);
        }
        // subtle cerulean margin shimmer
        const rim=tx.createLinearGradient(0,0,0,46);
        rim.addColorStop(0,'rgba(170,210,255,0.34)'); rim.addColorStop(1,'rgba(170,210,255,0)');
        tx.fillStyle=rim; tx.fillRect(0,0,512,46);
        const trumpetTex=track(new THREE.CanvasTexture(tc));
        trumpetTex.wrapS=THREE.RepeatWrapping; trumpetTex.encoding=THREE.sRGBEncoding;
        const prof=[[0.05,0],[0.08,0.3],[0.11,0.62],[0.15,1.0],[0.27,1.38],[0.54,1.72],[1.02,1.98],[1.60,2.14],[2.04,2.2]]
            .map(function(p){return new THREE.Vector2(p[0],p[1]);});
        const tg=track(new THREE.LatheGeometry(prof,80,0,Math.PI*2));
        const pa=tg.attributes.position;                       // ruffle & pleat the rim into five lobes
        for(let i=0;i<pa.count;i++){
            const x=pa.getX(i), y=pa.getY(i), z=pa.getZ(i);
            const r=Math.hypot(x,z); if(r<0.001) continue;
            const th=Math.atan2(z,x), f=Math.pow(y/2.2,2.6);
            const mod=1+0.055*Math.sin(5*th)*f + 0.014*Math.cos(10*th)*f;
            pa.setX(i,x*mod); pa.setZ(i,z*mod); pa.setY(i,y+0.11*Math.cos(5*th)*f);
        }
        tg.computeVertexNormals();
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        const trumpet=new THREE.Mesh(tg,track(applyPetalSheen(new THREE.MeshPhongMaterial({map:trumpetTex,
            emissive:new THREE.Color(0x2c4cb8),emissiveIntensity:0.24,shininess:86,specular:0xd8eaff,
            bumpMap:PETAL_BUMP_TULIP,bumpScale:0.013,
            transparent:true,opacity:0.97,side:THREE.DoubleSide}), 0.44, 2.4, 0x9ec6ff)));
        trumpet.castShadow=true; trumpet.position.y=-0.5; coreGroup.add(trumpet);
        const throatGlow=new THREE.PointLight(0xfff2b0,1.0,3.4); throatGlow.position.set(0,0.45,0); coreGroup.add(throatGlow);
        const stG=track(new THREE.CylinderGeometry(0.008,0.011,0.95,5));
        const stM=track(new THREE.MeshPhongMaterial({color:0xfffce8,emissive:0x998855}));
        const anG=track(new THREE.SphereGeometry(0.032,8,8));
        const anM=track(new THREE.MeshPhongMaterial({color:0xfff4c8,emissive:0xe6c266,emissiveIntensity:0.85}));
        for(let i=0;i<5;i++){ const a=(i/5)*Math.PI*2;
            const f=new THREE.Mesh(stG,stM); f.position.set(Math.cos(a)*0.05,0.35,Math.sin(a)*0.05);
            f.rotation.z=Math.cos(a)*0.12; f.rotation.x=Math.sin(a)*0.12; coreGroup.add(f);
            const an=new THREE.Mesh(anG,anM); an.position.set(Math.cos(a)*0.1,0.84,Math.sin(a)*0.1);
            coreItems.push({mesh:an,phase:i,baseY:0.84,sway:0.02}); coreGroup.add(an); }
        const cal=new THREE.Mesh(track(new THREE.ConeGeometry(0.17,0.44,10)),leafMat);
        cal.position.y=-0.62; coreGroup.add(cal);
        addInnerSparkles(560,1.3,1.0,0xc2dcff);
        addDewdrops(10, 0.7, 1.6, 1.1, 1.7);
        const mgCurve=addStem({points:[[0,-0.7,0],[0.45,-1.4,0.25],[-0.35,-2.2,-0.2],[0.3,-3.0,0.15],[-0.1,-3.6,0]],radius:0.036,calyx:false,
            leaves:[{t:0.35,angle:1.2,len:1.7,width:1.25,tilt:-1.0},{t:0.62,angle:4.3,len:1.55,width:1.12,tilt:-1.05}]});
        // Spiraling twining vine tendrils curling gracefully off the stem
        [{t:0.25, dir:1}, {t:0.52, dir:-1}].forEach(function(td){
            const bp=mgCurve.getPoint(td.t), pts=[];
            for(let k=0;k<=24;k++){
                const u=k/24, a=u*Math.PI*4.5*td.dir, r=0.06+u*0.24;
                pts.push(new THREE.Vector3(bp.x+td.dir*u*0.65+Math.cos(a)*r, bp.y+0.15-u*0.25+Math.sin(a)*r*0.6, bp.z+Math.sin(a)*r));
            }
            flowerGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.011, 5, false)), stemMat));
        });
        // Iconic tightly twisted spiral morning-glory bud branching off the vine
        const bStart=mgCurve.getPoint(0.20), bTip=bStart.clone().add(new THREE.Vector3(-0.75, 0.35, 0.45));
        flowerGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([bStart, bTip]), 8, 0.015, 5, false)), stemMat));
        const spiralBudGeo=track(new THREE.ConeGeometry(0.14, 0.72, 18, 12));
        const sbPos=spiralBudGeo.attributes.position;
        for(let i=0;i<sbPos.count;i++){
            const x=sbPos.getX(i), y=sbPos.getY(i), z=sbPos.getZ(i);
            const tw=(y+0.36)*3.8, cs=Math.cos(tw), sn=Math.sin(tw);
            sbPos.setX(i, x*cs - z*sn); sbPos.setZ(i, x*sn + z*cs);
        }
        spiralBudGeo.computeVertexNormals();
        const spiralBud=new THREE.Mesh(spiralBudGeo, track(applyPetalSheen(new THREE.MeshPhongMaterial({
            color:0x4a78f0, emissive:0x1e3288, emissiveIntensity:0.26, shininess:110, specular:0xd8ebff
        }), 0.42, 2.4, 0x9ec8ff)));
        spiralBud.position.copy(bTip).add(new THREE.Vector3(-0.12, 0.24, 0.08));
        spiralBud.rotation.set(0.35, 0.2, 0.52);
        flowerGroup.add(spiralBud);
    }

    function buildAnemone(){
        // Poppy anemone (Anemone coronaria): velvety scarlet silk petals with a
        // crisp ivory basal halo, pebbled midnight-indigo dome, iridescent
        // sapphire-tipped black stamens, and a lacy green involucre ruff below.
        const tA=track(makePetalTexture({base:'#fff7f4',mid:'#f22842',tip:'#b40c22',midStop:0.24,mottle:0.045,
            vein:'rgba(120,0,18,0.14)', basalFlare:{rgb:'255,248,242', alpha:0.75, reach:0.22}}));
        const tB=track(makePetalTexture({base:'#fff5f2',mid:'#e81c38',tip:'#a2081c',midStop:0.22,mottle:0.045,
            vein:'rgba(120,0,18,0.14)', basalFlare:{rgb:'255,246,240', alpha:0.78, reach:0.22}}));
        addRing({count:8,elevStart:56,opacity:0.98,emissive:'#c01830',emissiveInt:0.17,shininess:78,
            rimStr:0.44,rimPow:2.4,rimColor:0xff8090,
            texture:tA,twist:false,jitter:0.1,flutter:1.0,
            geo:{len:2.65,maxWidth:1.95,curl:0.36,cup:0.58,crinkle:0.34,widthBias:1.18,widthPow:0.48,ruffle:0.12,tipPinch:0.08}});
        addRing({count:7,azOffset:0.45,elevStart:40,opacity:0.98,emissive:'#b01228',emissiveInt:0.17,shininess:78,
            rimStr:0.44,rimPow:2.4,rimColor:0xff7488,
            texture:tB,twist:false,jitter:0.08,flutter:1.0,
            geo:{len:2.30,maxWidth:1.75,curl:0.42,cup:0.68,crinkle:0.32,widthBias:1.16,widthPow:0.48,ruffle:0.12,tipPinch:0.08}});
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        // Pebbled midnight-indigo velvet dome
        const eye=new THREE.Mesh(track(new THREE.SphereGeometry(0.31,26,22)),
            track(new THREE.MeshPhongMaterial({color:0x100c1e,emissive:0x080514,shininess:110,specular:0x8899cc})));
        eye.scale.y=0.74; eye.position.y=0.12; coreGroup.add(eye);
        const fG=track(new THREE.CylinderGeometry(0.008,0.012,0.52,5));
        const fM=track(new THREE.MeshPhongMaterial({color:0x1a142a,emissive:0x080614}));
        const aG=track(new THREE.SphereGeometry(0.035,8,8)); aG.scale(0.85,1.45,0.85);
        const aM=track(new THREE.MeshPhongMaterial({color:0x221c44,emissive:0x201858,emissiveIntensity:0.68,
            shininess:160,specular:0x99bbff}));
        const fil=[];
        for(let i=0;i<130;i++){
            const a=(i/130)*Math.PI*2 + Math.random()*0.1, rr=0.30+Math.random()*0.18;
            fil.push({a:a,rr:rr,phase:(i%3===0)?Math.random()*6.28:0});
        }
        addInstanced(fG,fM,130,function(d,i){
            const f=fil[i];
            d.position.set(Math.cos(f.a)*f.rr*0.82,0.28,Math.sin(f.a)*f.rr*0.82);
            d.rotation.set(Math.sin(f.a)*0.55,0,-Math.cos(f.a)*0.55);
        });
        const anInst=addInstanced(aG,aM,130,function(d,i){
            const f=fil[i];
            d.position.set(Math.cos(f.a)*(f.rr+0.10),0.52,Math.sin(f.a)*(f.rr+0.10));
        });
        for(let i=0;i<130;i++){
            if(i%3!==0) continue;
            const f=fil[i];
            instItems.push({inst:anInst,index:i,x:Math.cos(f.a)*(f.rr+0.10),z:Math.sin(f.a)*(f.rr+0.10),
                            baseY:0.52,phase:f.phase,sway:0.02});
        }
        // Signature lacy green involucre bract ruff tucked below the scarlet petals
        const ruffGeo=track(createPetalGeometry({len:0.95,maxWidth:0.24,curl:0.25,ruffle:0.28,droop:0.35,tipPinch:0.68,segU:18,segV:10}));
        for(let i=0;i<11;i++){
            const a=(i/11)*Math.PI*2;
            const br=new THREE.Mesh(ruffGeo, leafMat);
            br.position.set(Math.cos(a)*0.10, -0.42, Math.sin(a)*0.10);
            br.rotation.y=Math.atan2(Math.cos(a), Math.sin(a));
            br.rotation.x=0.28 + (i%2)*0.16;
            flowerGroup.add(br);
        }
        addInnerSparkles(560,1.0,0.7,0xff8899);
        addDewdrops(10, 0.7, 1.8, 0.25, 0.85);
        simpleStem(0.9,4.0);
    }

    // =====================================================================
    // FLOWER REGISTRY: builder + label + per-flower motion + glow colors
    // =====================================================================
    // ---------------- Dream seed: a flower invented on the spot ----------------
    function hsl(h,s,l){ return 'hsl('+(((h%360)+360)%360)+','+Math.round(s)+'%,'+Math.round(l)+'%)'; }
    const dreamState={ name:'Dream', latin:'Somnia mirabilis', desc:'', glow:0xffaaff, aura:0xff88cc, params:null };
    function regenDream(){
        const R=Math.random;
        const h1=R()*360, h2=h1+[24,42,135,175,210,295][Math.floor(R()*6)];
        const styles=['silk','crepe','crystal','flame','painted'];
        const style=styles[Math.floor(R()*styles.length)];
        const p={
            h1:h1, h2:h2, sat:56+R()*32, tipL:76+R()*15, midL:54+R()*16, baseL:28+R()*18,
            layers:3+Math.floor(R()*3), baseCount:5+Math.floor(R()*8), twoTone:R()<0.58,
            style:style,
            len:2.1+R()*1.5, wid:1.05+R()*1.05, curl:0.12+R()*0.62, cup:0.2+R()*0.65,
            recurve:R()<0.45?R()*0.52:0, ruffle:R()<0.55?R()*0.45:0, tipPinch:R()*0.68,
            notch:R()<0.25?0.14+R()*0.12:0,
            crinkle:style==='crepe'?0.55+R()*0.35:(R()<0.3?0.25:0),
            scallop:style==='crepe'?0.06+R()*0.04:0,
            elev:38+R()*32, elevStep:10+R()*12,
            freckles:R()<0.35?Math.floor(20+R()*42):0,
            core:['stamens','orb','spiral','halo','prism'][Math.floor(R()*5)],
            openBase:0.65+R()*0.45
        };
        dreamState.params=p;
        const adj=['Moonlit','Velvet','Opaline','Astral','Sable','Silver','Frost-kissed','Wild','Hollow','Star-born','Twilight','Gossamer','Obsidian','Luminous'];
        const noun=['Nocturne','Reverie','Chalice','Whisper','Halo','Lantern','Sonata','Veil','Mirage','Vesper','Wish','Aster','Crown','Relic'];
        dreamState.name=adj[Math.floor(R()*adj.length)]+' '+noun[Math.floor(R()*noun.length)];
        const la=['Somnia','Noctua','Lumina','Petala','Astra','Umbra','Caelum','Vespera'],
              lb=['mirabilis','somniorum','aurorae','nocturna','stellaris','serena','lucis','caelestis'];
        dreamState.latin=la[Math.floor(R()*la.length)]+' '+lb[Math.floor(R()*lb.length)];
        const descs=['Grown from a seed that fell out of a dream.','No two of these will ever bloom alike.',
            'It remembers a sky that never existed.','Picked on the far side of midnight.',
            'The night invented this one just for you.','Botanists deny it. The moon does not.',
            'Its petals were folded out of starlight and quiet.'];
        dreamState.desc=descs[Math.floor(R()*descs.length)];
        const gc=new THREE.Color(); gc.setHSL(((h1/360)%1+1)%1,0.75,0.62); dreamState.glow=gc.getHex();
        const ac=new THREE.Color(); ac.setHSL(((h2/360)%1+1)%1,0.7,0.5); dreamState.aura=ac.getHex();
        const D=FLOWERS.dream;
        D.label='✨ '+dreamState.name; D.latin=dreamState.latin; D.desc=dreamState.desc;
        D.glow=dreamState.glow; D.aura=dreamState.aura; D.open=p.openBase;
    }
    // Shared procedural builder for the Dream generator
    function buildProcedural(p, glow){
        const bump = p.style==='crystal' ? PETAL_BUMP_GLASS : PETAL_BUMP_SILK;
        for(let L=0; L<p.layers; L++){
            const f=L/Math.max(1,p.layers-1);
            const hh=p.twoTone ? (L%2 ? p.h2 : p.h1) : p.h1+(p.h2-p.h1)*f*0.4;
            const tCfg={
                base:hsl(hh+8,p.sat,p.baseL), mid:hsl(hh,p.sat,p.midL),
                tip:hsl(hh-6,Math.max(30,p.sat-14),p.tipL),
                midStop:0.45, vein:'rgba(255,255,255,0.10)', mottle:0.05,
                freckles:(L===p.layers-1)?p.freckles:0, freckleRGB:p.freckleRGB||'120,30,60'
            };
            if(p.style==='crystal'){ tCfg.facets=true; tCfg.glint={x:0.5,y:0.55,r:24,a:0.85}; }
            if(p.style==='flame'){ tCfg.spine={rgb:'255,240,210',w:5.2,a:0.85,reach:0.86}; }
            if(p.style==='painted'){ tCfg.stripes={rgb:'255,255,255',count:9,alpha:0.20,len:0.65}; }
            const tex=track(makePetalTexture(tCfg));
            const cnt=Math.max(4,p.baseCount-L);
            addRing({count:cnt, texture:tex,
                bumpMap:bump, bumpScale:p.style==='crystal'?0.035:0.018,
                shininess:p.style==='crystal'?190:105,
                rimStr:0.42, rimPow:2.5, rimColor:glow,
                geo:{len:p.len*(1-0.15*L), maxWidth:p.wid*(1-0.1*L),
                     curl:p.curl+0.1*L, cup:p.cup, recurve:p.recurve*(L===0?1:0.4),
                     ruffle:p.ruffle, crinkle:p.crinkle||0, scallop:p.scallop||0,
                     tipPinch:p.tipPinch, notch:p.notch,
                     widthPow:0.72, segU:36, segV:22},
                elevStart:p.elev-L*p.elevStep, azOffset:L*Math.PI/cnt,
                scale:1, opacity:0.97, emissive:p.emissive||'#331122', emissiveInt:0.22, jitter:0.14});
        }
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        if(p.core==='orb'){
            const orb=new THREE.Mesh(track(new THREE.SphereGeometry(0.34,24,18)),
                track(new THREE.MeshPhongMaterial({color:0xfff4e0, emissive:glow,
                    emissiveIntensity:0.85, shininess:130})));
            orb.position.y=0.42; coreGroup.add(orb);
        } else if(p.core==='halo'){
            const gem=new THREE.Mesh(track(new THREE.OctahedronGeometry(0.22,0)),
                track(new THREE.MeshPhongMaterial({color:0xffffff,emissive:glow,emissiveIntensity:0.8,shininess:180})));
            gem.position.y=0.52; coreGroup.add(gem);
            coreItems.push({type:'spin',mesh:gem,speed:0.55,phase:0,baseY:0.52,sway:0.04});
            const ring=new THREE.Mesh(track(new THREE.TorusGeometry(0.76,0.022,8,64)),
                track(new THREE.MeshPhongMaterial({color:0xfff4ff,emissive:glow,emissiveIntensity:0.9,shininess:180})));
            ring.rotation.x=Math.PI/2-0.2; ring.position.y=0.88; coreGroup.add(ring);
            coreItems.push({type:'spin',mesh:ring,speed:-0.35,phase:1.1,baseY:0.88,sway:0.05});
        } else if(p.core==='prism'){
            const pr=new THREE.Mesh(track(new THREE.OctahedronGeometry(0.30,0)),
                track(new THREE.MeshPhongMaterial({color:0xf8f8ff,emissive:glow,emissiveIntensity:0.65,
                    shininess:220,specular:0xffffff,transparent:true,opacity:0.92})));
            pr.scale.set(0.75, 1.55, 0.75); pr.position.y=0.68; coreGroup.add(pr);
            coreItems.push({type:'spin',mesh:pr,speed:0.42,phase:0.4,baseY:0.68,sway:0.06});
        } else if(p.core==='spiral'){
            const GA=Math.PI*(3-Math.sqrt(5));
            const sg=track(new THREE.SphereGeometry(0.05,8,6));
            const sm=track(new THREE.MeshPhongMaterial({color:0x2a1020, emissive:glow,
                emissiveIntensity:0.35, shininess:60}));
            addInstanced(sg,sm,140,function(d,i){
                const r=0.06+0.4*Math.sqrt(i/140), a=i*GA;
                d.position.set(Math.cos(a)*r,0.34+Math.sin(i)*0.004,Math.sin(a)*r);
                d.scale.setScalar(0.5+0.7*Math.sqrt(i/140));
            });
        } else {
            const fg=track(new THREE.CylinderGeometry(0.012,0.018,0.6,5));
            const fm=track(new THREE.MeshPhongMaterial({color:0xfff0c8, emissive:0x664411, shininess:80}));
            const ag=track(new THREE.SphereGeometry(0.05,8,6));
            const am=track(new THREE.MeshPhongMaterial({color:0xffe9a8, emissive:glow,
                emissiveIntensity:0.6}));
            addInstanced(fg,fm,26,function(d,i){
                const a=i/26*Math.PI*2, r=0.16+((i%3)*0.05);
                d.position.set(Math.cos(a)*r,0.42,Math.sin(a)*r);
                d.rotation.set(-Math.sin(a)*0.5,0,Math.cos(a)*0.5);
            });
            const anthers=addInstanced(ag,am,26,function(d,i){
                const a=i/26*Math.PI*2, r=0.16+((i%3)*0.05);
                d.position.set(Math.cos(a)*(r+0.10),0.70,Math.sin(a)*(r+0.10));
            });
            for(let i=0;i<26;i++){
                const a=i/26*Math.PI*2, r=0.16+((i%3)*0.05);
                if(i%4===0) instItems.push({inst:anthers, index:i, x:Math.cos(a)*(r+0.10),
                                            z:Math.sin(a)*(r+0.10), baseY:0.70, phase:a*2, sway:0.03});
            }
        }
        addInnerSparkles(180,1.2,0.9,glow);
        addDewdrops(8, 0.7, 1.8, 0.25, 0.85);
        simpleStem(0.6+Math.random()*2, 2.8+Math.random()*2);
    }

    function buildDream(){
        if(!dreamState.params) regenDream();
        buildProcedural(dreamState.params, dreamState.glow);
    }

    // Ember — Flamma caerulea: a bespoke cold-blue flame bloom with sinuous
    // glacial-cobalt flame tongues, an inner cyan-blue emissive flame spine,
    // a levitating sapphire flame crystal, rising blue sparks, and a frosted
    // midnight-slate stem.
    const EMBER_GLOW=0x63b4ff;
    function buildEmber(){
        const outerTex=track(makePetalTexture({
            base:'#081634', mid:'#1858c8', tip:'#7cc8ff', midStop:0.46,
            vein:'rgba(140,210,255,0.16)', mottle:0.04, paleEdge:false,
            spine:{rgb:'130,224,255', w:5.5, a:0.78, reach:0.86}
        }));
        const innerTex=track(makePetalTexture({
            base:'#0a1c44', mid:'#2472e8', tip:'#a2e2ff', midStop:0.48,
            vein:'rgba(165,230,255,0.20)', mottle:0.03, paleEdge:false,
            spine:{rgb:'195,244,255', w:4.8, a:0.90, reach:0.84}
        }));
        const rings=[
            {count:9, len:3.20, wd:1.42, elev:48, tex:outerTex, rec:0.32, ruf:0.32, em:0.24},
            {count:8, len:2.65, wd:1.22, elev:64, tex:outerTex, rec:0.22, ruf:0.28, em:0.28},
            {count:7, len:2.10, wd:1.00, elev:80, tex:innerTex, rec:0.14, ruf:0.24, em:0.32},
            {count:6, len:1.52, wd:0.78, elev:98, tex:innerTex, rec:0.06, ruf:0.20, em:0.36}];
        rings.forEach(function(r, i){
            addRing({
                count:r.count, azOffset:i*0.42, elevStart:r.elev, opacity:0.95,
                emissive:'#1850a8', emissiveInt:r.em, shininess:135, specular:0xd2f0ff,
                bumpMap:PETAL_BUMP_SILK, bumpScale:0.020,
                rimStr:0.48, rimPow:2.4, rimColor:0x88dcff,
                texture:r.tex, twistAmt:0.24, jitter:0.14, flutter:1.15,
                geo:{len:r.len, maxWidth:r.wd, curl:0.38+i*0.08, cup:0.42, recurve:r.rec,
                     ruffle:r.ruf, tipPinch:0.52, widthPow:0.78, segU:40, segV:22}
            });
        });
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        // Levitating faceted sapphire-ice flame crystal
        const flameMat=track(new THREE.MeshPhongMaterial({
            color:0xb8e8ff, emissive:0x3898ff, emissiveIntensity:0.88,
            shininess:220, specular:0xffffff, transparent:true, opacity:0.92
        }));
        const flameCore=new THREE.Mesh(track(new THREE.OctahedronGeometry(0.24, 0)), flameMat);
        flameCore.scale.set(0.72, 1.85, 0.72); flameCore.position.y=0.66; coreGroup.add(flameCore);
        coreItems.push({type:'spin', mesh:flameCore, speed:0.48, phase:0, baseY:0.66, sway:0.06});
        // Rising blue ember sparks
        const spGeo=track(new THREE.SphereGeometry(0.028, 6, 5));
        const spMat=track(new THREE.MeshPhongMaterial({color:0xd8f4ff, emissive:0x58b8ff, emissiveIntensity:0.92}));
        const spArr=[];
        for(let i=0;i<32;i++){
            const a=Math.random()*6.28, rr=0.14+Math.random()*0.48;
            spArr.push({x:Math.cos(a)*rr, z:Math.sin(a)*rr, y:0.35+Math.random()*1.2, phase:Math.random()*6.28});
        }
        const spInst=addInstanced(spGeo, spMat, 32, function(d,i){ const s=spArr[i]; d.position.set(s.x,s.y,s.z); });
        for(let i=0;i<32;i++){ const s=spArr[i];
            instItems.push({inst:spInst, index:i, x:s.x, z:s.z, baseY:s.y, phase:s.phase, sway:0.06, rise:true, spd:0.35+Math.random()*0.35}); }
        addInnerSparkles(480, 1.5, 1.4, 0x80d4ff);
        // Frosted midnight-slate stem & leaves
        const iceStem=track(new THREE.MeshPhongMaterial({color:0x101c30, emissive:0x0a1a38, bumpMap:stemTex, bumpScale:0.018, shininess:65, specular:0x88c8ff}));
        const iceLeaf=track(applyPetalSheen(new THREE.MeshPhongMaterial({color:0x14243e, emissive:0x0c2044, bumpMap:LEAF_BUMP, bumpScale:0.025, shininess:75, specular:0x9ad8ff, side:THREE.DoubleSide}), 0.34, 2.8, 0x70c8ff));
        addStem({points:[[0,0.02,0],[0.06,-1.2,0.03],[-0.06,-2.4,-0.03],[0.02,-3.6,0]], radius:0.052, mat:iceStem, leafMat:iceLeaf,
            leaves:[{t:0.42,angle:0.85,len:1.75,width:0.48,tilt:-0.98},{t:0.65,angle:3.8,len:1.5,width:0.42,tilt:-1.08}]});
    }

    // Cindervane — blackened metal petals with the forge seams still glowing in
    // them. Three ideas carry the whole look:
    //
    // The heat *leaves* the flower. Each petal runs molten at the base and cools
    // to charcoal at the tip, so the bloom reads as something cooling from a
    // white-hot heart outward rather than something painted orange. The vein
    // curves the texture painter already draws become the seams, which is why
    // they run base-to-tip: that is the direction metal cracks as it cools.
    //
    // It is forged, not grown. Every other flower here is radially symmetric.
    // These rings sweep their elevation from one side of the ring to the other,
    // so the bloom fans open asymmetrically, and the petals recurve and ruffle
    // like sheet metal that warped in the heat instead of cupping like tissue.
    //
    // Only two hues and one accent: near-black body, ember orange in the seams,
    // one white-hot point at the centre. No greens, no pinks — the charred stem
    // is why it needs its own leaf material.
    function buildCindervane(){
        // Two textures per petal doing two different jobs. The diffuse map is the
        // cold metal and stays almost black — the scene's warm lights would
        // otherwise lift charcoal straight to tan. The emissive map is black
        // except along the seams, so only the cracks put out light.
        // The body is nearly black and stays that way — almost all of the light
        // comes from one hot line down each petal's spine, so the flower reads
        // as an outline rather than a lit surface. The diffuse map is dark
        // enough that the scene's warm lights cannot lift it back to tan; the
        // emissive map is black except for the spine and a whisper of seam.
        const outerTex=track(makePetalTexture({
            base:'#231d18', mid:'#121011', tip:'#08070a', midStop:0.30,
            vein:'rgba(70,56,48,0.35)', mottle:0.04, paleEdge:false}));
        const outerHeat=track(makePetalTexture({
            base:'#160600', mid:'#070200', tip:'#000000', midStop:0.30,
            vein:'rgba(255,132,36,0.22)', mottle:0, paleEdge:false, silk:false,
            cracks:{rgb:'255,136,42', count:10, a:0.44},
            spine:{rgb:'255,196,120', w:6.5, a:1.0, reach:0.88}}));
        const innerTex=track(makePetalTexture({
            base:'#2b231c', mid:'#161213', tip:'#0a090c', midStop:0.34,
            vein:'rgba(84,66,56,0.35)', mottle:0.04, paleEdge:false}));
        const innerHeat=track(makePetalTexture({
            base:'#1e0900', mid:'#0a0300', tip:'#000000', midStop:0.30,
            vein:'rgba(255,152,50,0.24)', mottle:0, paleEdge:false, silk:false,
            cracks:{rgb:'255,156,58', count:8, a:0.48},
            spine:{rgb:'255,214,150', w:5.5, a:1.0, reach:0.84}}));
        // elevStart -> elevEnd sweeps around the ring, which is what fans the
        // bloom to one side; shininess is pushed high so the seams catch a
        // hard metal specular rather than a soft petal sheen
        // color pulls the diffuse down hard: this scene throws a lot of warm light
        // and cold metal has to survive it. specular is steel-white, not the warm
        // petal specular the other flowers use.
        const METAL={color:0x2e2a26, specular:0x665e55, twist:false,
                     emissive:'#ffffff', opacity:0.99,
                     bumpMap:PETAL_BUMP_METAL, bumpScale:0.042, rimStr:0};
        // Flat and open, in the same broad-blade language as Rimeglass — few
        // large plates laid nearly level rather than many narrow ones splayed
        // into a star. Broad blades are what let the seams read: a narrow spike
        // shows one line, a wide plate shows the whole cracked pattern across it.
        //
        // `cup` stays low so each plate lies like beaten sheet rather than
        // curling into a wall, and the elevations sweep around the ring so the
        // bloom fans up on one side and settles on the other.
        const collar=track(makePetalTexture({base:'#3a2c26', mid:'#1e1715', tip:'#100c0b',
            midStop:0.34, vein:'rgba(80,62,54,0.45)', mottle:0.05, paleEdge:false}));
        addRing(Object.assign({},METAL,{count:5,elevStart:10,elevEnd:44,
            emissiveInt:1.15,shininess:150,texture:outerTex,emissiveMap:outerHeat,
            jitter:0.20,flutter:0.5,
            geo:{len:3.50,maxWidth:1.34,curl:0.20,cup:0.20,fold:0.22,recurve:0.14,
                 ruffle:0.16,tipPinch:0.44,widthPow:0.96,segU:40,segV:21}}));
        addRing(Object.assign({},METAL,{count:4,azOffset:0.68,elevStart:30,elevEnd:70,
            emissiveInt:1.20,shininess:150,texture:outerTex,emissiveMap:outerHeat,
            jitter:0.18,flutter:0.6,
            geo:{len:2.70,maxWidth:1.12,curl:0.24,cup:0.24,fold:0.22,recurve:0.10,
                 ruffle:0.14,tipPinch:0.46,widthPow:0.95,segU:36,segV:19}}));
        addRing(Object.assign({},METAL,{count:3,azOffset:2.1,elevStart:52,elevEnd:88,
            emissiveInt:1.30,shininess:160,texture:innerTex,emissiveMap:innerHeat,
            jitter:0.16,flutter:0.7,
            geo:{len:1.90,maxWidth:0.86,curl:0.28,cup:0.28,fold:0.20,recurve:0.06,
                 ruffle:0.12,tipPinch:0.48,widthPow:0.94,segU:32,segV:17}}));
        // a couple of short dark plates tucked under the fan, hiding where the
        // blades meet the stem
        addRing(Object.assign({},METAL,{count:4,azOffset:0.3,elevStart:-14,
            emissiveInt:0.30,shininess:120,texture:collar,emissiveMap:outerHeat,
            jitter:0.16,flutter:0.4,scale:0.92,
            geo:{len:1.70,maxWidth:0.58,curl:0.18,fold:0.38,droop:0.30,
                 tipPinch:0.55,widthPow:0.80,segU:28,segV:14}}));
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        // the one white-hot point — the additive bloom pass turns this into the
        // glare that sells the whole thing, so it is deliberately near-white
        // kept small and amber rather than large and white: the bloom pass adds
        // its own glare on top, and a white-hot ball this close to the camera
        // washes the seams out of the inner petals entirely
        const heart=new THREE.Mesh(track(new THREE.SphereGeometry(0.19,24,18)),
            track(new THREE.MeshPhongMaterial({color:0xffcf94,emissive:0xff6a10,
                emissiveIntensity:0.5,shininess:170})));
        heart.position.y=0.20; heart.scale.y=0.80; coreGroup.add(heart);

        // a bed of cooling coals packed round the heart, hottest at the centre
        const GA=Math.PI*(3-Math.sqrt(5));
        const coalGeo=track(new THREE.SphereGeometry(0.052,8,6));
        const coalHot=track(new THREE.MeshPhongMaterial({color:0x3a1c10,emissive:0xff5c12,
            emissiveIntensity:0.75,shininess:60}));
        const coalCold=track(new THREE.MeshPhongMaterial({color:0x1c1412,emissive:0x943008,
            emissiveIntensity:0.30,shininess:45}));
        function coalPlacer(off){
            return function(d,i){
                const idx=i*2+off, r=0.54*Math.sqrt((idx+0.5)/120), a=idx*GA;
                d.position.set(Math.cos(a)*r, 0.13-0.08*(r/0.54)*(r/0.54), Math.sin(a)*r);
                d.rotation.y=-a;
                d.scale.set(0.9,0.62,1.25);
            };
        }
        addInstanced(coalGeo,coalHot,60,coalPlacer(0));
        addInstanced(coalGeo,coalCold,60,coalPlacer(1));

        // sparks lifting off the heart, clustered rather than evenly scattered
        const sparkGeo=track(new THREE.SphereGeometry(0.030,6,5));
        const sparkMat=track(new THREE.MeshPhongMaterial({color:0xffc78a,emissive:0xff7a18,
            emissiveIntensity:0.7}));
        const sparks=[];
        for(let i=0;i<34;i++){
            const a=Math.random()*Math.PI*2, rr=0.16+Math.random()*0.42;
            sparks.push({x:Math.cos(a)*rr, z:Math.sin(a)*rr,
                         y:0.42+Math.random()*0.80, phase:Math.random()*Math.PI*2});
        }
        const sparkInst=addInstanced(sparkGeo,sparkMat,34,function(d,i){
            const s=sparks[i]; d.position.set(s.x,s.y,s.z);
        });
        for(let i=0;i<34;i++){ const s=sparks[i];
            instItems.push({inst:sparkInst,index:i,x:s.x,z:s.z,baseY:s.y,phase:s.phase,sway:0.06,rise:true,spd:0.42+Math.random()*0.38}); }

        addInnerSparkles(420,1.9,1.1,0xffa040);
        // charred stem and leaves: this bloom has no green anywhere in it
        const charMat=track(new THREE.MeshPhongMaterial({color:0x0a0706,emissive:0x0a0301,
            bumpMap:PETAL_BUMP_METAL,bumpScale:0.025,shininess:28}));
        const charLeaf=track(new THREE.MeshPhongMaterial({color:0x0c0908,emissive:0x0d0402,
            bumpMap:LEAF_BUMP,bumpScale:0.028,shininess:32,specular:0x44332a,side:THREE.DoubleSide}));
        addStem({points:[[0,0.02,0],[0.09,-1.2,0.05],[-0.07,-2.4,-0.04],[0.03,-3.6,0]],
            radius:0.062,mat:charMat,leafMat:charLeaf,
            leaves:[{t:0.42,angle:0.9,len:1.9,width:0.52,tilt:-0.95},
                    {t:0.66,angle:3.9,len:1.6,width:0.44,tilt:-1.05}]});
    }

    // A throat you can see down into. Every other flower here presents a face;
    // these two present an opening. The rings do not fan evenly — each tier
    // stands more upright than the one below it until the innermost leans back
    // over the centre, so the eye is led inward and down instead of across. An
    // open-ended tapered funnel gives that descent a surface, and the only light
    // is at the bottom of it, which is what makes the depth read as somewhere
    // rather than as a shadow.
    function addThroat(cfg){
        const tc=document.createElement('canvas'); tc.width=64; tc.height=256;
        const tx=tc.getContext('2d');
        const g=tx.createLinearGradient(0,256,0,0);          // 0 = floor, 1 = rim
        cfg.stops.forEach(function(s){ g.addColorStop(s[0],s[1]); });
        tx.fillStyle=g; tx.fillRect(0,0,64,256);
        const tex=track(new THREE.CanvasTexture(tc)); tex.encoding=THREE.sRGBEncoding;
        const funnel=new THREE.Mesh(
            track(new THREE.CylinderGeometry(cfg.rim,cfg.floor,cfg.depth,36,1,true)),
            track(new THREE.MeshPhongMaterial({map:tex,side:THREE.DoubleSide,
                emissive:new THREE.Color(cfg.emissive),emissiveIntensity:cfg.emissiveInt||0.35,
                shininess:cfg.shininess||70,transparent:true,opacity:0.98})));
        funnel.position.y=cfg.y; coreGroup.add(funnel);
        const spark=new THREE.Mesh(track(new THREE.SphereGeometry(cfg.lightR||0.13,18,14)),
            track(new THREE.MeshPhongMaterial({color:cfg.lightC,emissive:cfg.lightE,
                emissiveIntensity:cfg.lightI||0.9,shininess:150})));
        spark.position.y=cfg.y-cfg.depth*0.42;
        coreItems.push({mesh:spark,phase:0.7,baseY:spark.position.y,sway:0.018});
        coreGroup.add(spark);
    }

    // Seraphel — tiers of gold folded around a light at the bottom of the well.
    // Warm, ceremonial, symmetrical on purpose: where Cindervane is forged and
    // lopsided, this one should look like it was *granted*. The rings floating
    // above the throat are the only parts that never touch the flower.
    function buildSeraphel(){
        const skirt=track(makePetalTexture({base:'#4a2f06', mid:'#d9a23a', tip:'#fff4d0',
            midStop:0.52, midrib:'rgba(255,238,186,0.38)',
            vein:'rgba(255,242,205,0.13)', mottle:0.04, paleEdge:false}));
        const tier=track(makePetalTexture({base:'#3a2204', mid:'#eabc52', tip:'#fffaf0',
            midStop:0.58, midrib:'rgba(255,246,212,0.44)', mottle:0.03, paleEdge:false}));
        // elevations climb hard — the last tier passes vertical and leans back in
        const rings=[[13,16,3.30,0.84,skirt],[12,54,2.70,0.74,skirt],
                     [11,90,2.05,0.60,tier],[10,114,1.34,0.46,tier],[9,130,0.94,0.36,tier]];
        rings.forEach(function(r,i){
            addRing({count:r[0],azOffset:i*0.29,elevStart:r[1],opacity:0.97,
                emissive:'#9a6410',emissiveInt:0.24+i*0.04,shininess:125,texture:r[4],
                twist:false,jitter:0.13,flutter:0.7,
                geo:{len:r[2],maxWidth:r[3],curl:0.28,cup:0.40,recurve:i===0?0.24:0.08,
                     fold:0.30,tipPinch:0.46,widthPow:0.80,segU:34,segV:17}});
        });
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        addThroat({rim:0.74,floor:0.09,depth:1.34,y:0.46,
            stops:[[0,'#2a1803'],[0.35,'#8a5c14'],[0.72,'#e8bb56'],[1,'#fff6dc']],
            emissive:'#a06c14',emissiveInt:0.40,
            lightC:0xfff2cf,lightE:0xffb02a,lightI:0.95,lightR:0.15});
        const haloGrp1=new THREE.Group(); haloGrp1.position.y=1.50; coreGroup.add(haloGrp1);
        const haloMat1=track(new THREE.MeshPhongMaterial({color:0xfff0c4,emissive:0xffc04a,
                emissiveIntensity:0.85,shininess:190,specular:0xffffff}));
        const halo=new THREE.Mesh(track(new THREE.TorusGeometry(1.04,0.024,10,80)), haloMat1);
        halo.rotation.x=Math.PI/2-0.16; haloGrp1.add(halo);
        // subtle gilded filigree beads orbiting the outer halo
        const beadGeo=track(new THREE.OctahedronGeometry(0.042, 0));
        for(let i=0;i<8;i++){
            const a=(i/8)*Math.PI*2;
            const bd=new THREE.Mesh(beadGeo, haloMat1);
            bd.position.set(Math.cos(a)*1.04, Math.sin(a)*1.04, 0);
            halo.add(bd);
        }
        coreItems.push({type:'spin',mesh:haloGrp1,speed:0.18,phase:0,baseY:1.50,sway:0.035});

        const haloGrp2=new THREE.Group(); haloGrp2.position.y=1.80; coreGroup.add(haloGrp2);
        const halo2=new THREE.Mesh(track(new THREE.TorusGeometry(0.62,0.015,10,64)),
            track(new THREE.MeshPhongMaterial({color:0xfff6de,emissive:0xffcf6a,
                emissiveIntensity:0.75,shininess:190,specular:0xffffff})));
        halo2.rotation.x=Math.PI/2+0.22; haloGrp2.add(halo2);
        coreItems.push({type:'spin',mesh:haloGrp2,speed:-0.26,phase:1.6,baseY:1.80,sway:0.045});
        // motes rising out of the throat, not scattered over the whole flower
        const moteGeo=track(new THREE.SphereGeometry(0.026,6,5));
        const moteMat=track(new THREE.MeshPhongMaterial({color:0xfff0c8,emissive:0xffbe4a,
            emissiveIntensity:0.9}));
        const motes=[];
        for(let i=0;i<28;i++){
            const a=Math.random()*Math.PI*2, rr=0.06+Math.random()*0.30;
            motes.push({x:Math.cos(a)*rr,z:Math.sin(a)*rr,
                        y:0.55+Math.random()*0.95,phase:Math.random()*Math.PI*2});
        }
        const moteInst=addInstanced(moteGeo,moteMat,28,function(d,i){
            const m=motes[i]; d.position.set(m.x,m.y,m.z);
        });
        for(let i=0;i<28;i++){ const m=motes[i];
            instItems.push({inst:moteInst,index:i,x:m.x,z:m.z,baseY:m.y,phase:m.phase,sway:0.075,rise:true,spd:0.28+Math.random()*0.26}); }
        addInnerSparkles(520,1.5,1.6,0xffd884);
        const goldStem=track(new THREE.MeshPhongMaterial({map:stemTex,color:0x6a5426,emissive:0x221604,
            bumpMap:stemTex,bumpScale:0.018,shininess:75,specular:0xffe49c}));
        const goldLeaf=track(applyPetalSheen(new THREE.MeshPhongMaterial({map:leafTex,color:0x7c6430,emissive:0x261805,
            bumpMap:LEAF_BUMP,bumpScale:0.024,shininess:80,specular:0xffe6a4,side:THREE.DoubleSide}), 0.30, 2.8, 0xffe498));
        addStem({points:[[0,0.02,0],[0.05,-1.2,0.03],[-0.05,-2.4,-0.02],[0.02,-3.6,0]],radius:0.058,
            mat:goldStem,leafMat:goldLeaf,
            leaves:[{t:0.44,angle:0.8,len:1.8,width:0.5,tilt:-1.0},
                    {t:0.66,angle:3.8,len:1.5,width:0.44,tilt:-1.1}]});
    }

    // Rimeglass — six blades of frozen glass and nothing else. Monochrome by
    // rule: graphite through silver to white, not one degree of hue anywhere,
    // because a single warm tint is enough to make it read as a grey petal
    // instead of a mineral. Three things carry it:
    //
    // Few, broad blades. Where the other flowers stack dozens of petals, this
    // has six large ones and two small, so each blade is big enough to hold a
    // glint and to show the dark rim against the pale interior.
    //
    // A hard four-point star on every blade, painted into the texture so it
    // curls with the surface. Soft highlights read as wet; spiked ones read as
    // faceted, and that difference is the entire material.
    //
    // Lopsided on purpose. The rings sweep their elevation right around, so the
    // blades fan up on one side and hang on the other, and a pair of dark
    // filaments trail out past them — the asymmetry is what stops it settling
    // into a daisy.
    function buildRimeglass(){
        const blade=track(makePetalTexture({base:'#0d0f12', mid:'#6f767e', tip:'#dde4eb',
            midStop:0.44, midrib:'rgba(255,255,255,0.44)', vein:'rgba(226,232,238,0.10)',
            mottle:0.05, paleEdge:false, facets:true, glint:{x:0.5,y:0.58,r:31,a:0.95}}));
        const blade2=track(makePetalTexture({base:'#090b0e', mid:'#5d646c', tip:'#cdd5de',
            midStop:0.48, midrib:'rgba(255,255,255,0.36)', vein:'rgba(214,222,231,0.09)',
            mottle:0.05, paleEdge:false, facets:true, glint:{x:0.44,y:0.50,r:26,a:0.85}}));
        const GLASS={color:0xacb4bd, specular:0xffffff, twist:false, opacity:0.97,
                     emissive:'#28303a', bumpMap:PETAL_BUMP_GLASS, bumpScale:0.042,
                     rimStr:0.42, rimPow:3.4, rimColor:0xe6f2ff};
        addRing(Object.assign({},GLASS,{count:5,elevStart:20,elevEnd:78,
            emissiveInt:0.30,shininess:210,texture:blade,jitter:0.20,flutter:0.5,
            geo:{len:3.35,maxWidth:1.24,curl:0.26,cup:0.30,fold:0.34,recurve:0.16,
                 tipPinch:0.60,widthPow:0.94,segU:38,segV:19}}));
        addRing(Object.assign({},GLASS,{count:4,azOffset:0.72,elevStart:52,elevEnd:104,
            emissiveInt:0.26,shininess:210,texture:blade2,jitter:0.18,flutter:0.6,
            geo:{len:2.35,maxWidth:0.94,curl:0.30,cup:0.34,fold:0.36,recurve:0.10,
                 tipPinch:0.62,widthPow:0.92,segU:34,segV:17}}));
        coreGroup=new THREE.Group(); flowerGroup.add(coreGroup);
        // a small dark seed at the heart — plus a suspended faceted ice prism
        const pod=new THREE.Mesh(track(new THREE.SphereGeometry(0.20,20,16)),
            track(new THREE.MeshPhongMaterial({color:0x0d0f13,emissive:0x1b2029,
                emissiveIntensity:0.5,shininess:180,specular:0xffffff})));
        pod.position.y=0.24; pod.scale.set(1,0.78,1.18); coreGroup.add(pod);
        const icePrism=new THREE.Mesh(track(new THREE.OctahedronGeometry(0.16, 0)),
            track(new THREE.MeshPhongMaterial({color:0xe8f0f8,emissive:0x607080,emissiveIntensity:0.45,
                shininess:240,specular:0xffffff,transparent:true,opacity:0.86})));
        icePrism.scale.set(0.68, 1.75, 0.68); icePrism.position.y=0.78; coreGroup.add(icePrism);
        coreItems.push({type:'spin',mesh:icePrism,speed:0.35,phase:0.5,baseY:0.78,sway:0.045});
        // dark filaments trailing out past the blades, each ending in a bud
        const filMat=track(new THREE.MeshPhongMaterial({color:0x0b0d10,emissive:0x141a22,
            emissiveIntensity:0.35,shininess:140,specular:0xdfe6ee}));
        const budGeo=track(new THREE.SphereGeometry(0.055,10,8));
        [[2.35,0.62,0.55],[1.95,-0.34,1.35],[1.55,0.18,2.45]].forEach(function(t){
            const reach=t[0], lift=t[1], dir=t[2];
            const pts=[new THREE.Vector3(0,0.22,0),
                       new THREE.Vector3(Math.cos(dir)*reach*0.35,0.34+lift*0.35,Math.sin(dir)*reach*0.35),
                       new THREE.Vector3(Math.cos(dir)*reach*0.72,0.30+lift*0.80,Math.sin(dir)*reach*0.72),
                       new THREE.Vector3(Math.cos(dir)*reach,0.20+lift,Math.sin(dir)*reach)];
            const curve=new THREE.CatmullRomCurve3(pts);
            coreGroup.add(new THREE.Mesh(
                track(new THREE.TubeGeometry(curve,26,0.019,6,false)),filMat));
            const bud=new THREE.Mesh(budGeo,filMat);
            bud.position.copy(pts[3]); bud.scale.set(1,0.7,1.5);
            coreItems.push({mesh:bud,phase:dir*1.7,baseY:bud.position.y,sway:0.03});
            coreGroup.add(bud);
        });
        addInnerSparkles(460,1.9,1.2,0xdfe8f2);
        // pale ash-grey stem: no green anywhere on this one either
        const ashMat=track(new THREE.MeshPhongMaterial({color:0x1a1f25,emissive:0x0b0f14,
            bumpMap:PETAL_BUMP_GLASS,bumpScale:0.02,shininess:80,specular:0xc8d2dc}));
        const ashLeaf=track(applyPetalSheen(new THREE.MeshPhongMaterial({color:0x222a31,emissive:0x0d1218,
            bumpMap:LEAF_BUMP,bumpScale:0.028,shininess:95,specular:0xd8e2ec,side:THREE.DoubleSide}), 0.30, 3.2, 0xd8e4f0));
        addStem({points:[[0,0.02,0],[0.06,-1.2,0.04],[-0.06,-2.4,-0.03],[0.02,-3.6,0]],
            radius:0.052,mat:ashMat,leafMat:ashLeaf,
            leaves:[{t:0.45,angle:1.0,len:1.7,width:0.46,tilt:-1.0},
                    {t:0.68,angle:3.95,len:1.4,width:0.40,tilt:-1.1}]});
    }

    const FLOWERS = {
        seraphel:  { label:'Seraphel',        latin:'Aurum seraphicum',        build:buildSeraphel,
                     open:0.34, glow:0xffc861, aura:0xffd88a, glowBoost:1.15,
                     desc:'Nine tiers of gold, folded around a light that was given, not lit.',
                     motion:{shimmer:1.5, pulse:0.024, pulses:0.5, ripple:0.016, rippleS:0.6,
                             byRing:true, bob:0.035, bobs:0.42, nx:0.025, nxs:0.32} },
        rimeglass: { label:'Rimeglass',       latin:'Vitrum pruinae',          build:buildRimeglass,
                     open:0.46, glow:0xdfe8f2, aura:0xaebccc, glowBoost:1.0, ringTint:0x9fb4c8,
                     desc:'Six blades of frozen glass, with the light still caught inside them.',
                     motion:{shimmer:1.8, ripple:0.018, rippleS:0.7, byRing:true,
                             nx:0.045, nxs:0.36, nz:0.035, nzs:0.3, bob:0.03, bobs:0.44} },
        peony:     { label:'Peony',           latin:'Paeonia lactiflora',      build:buildPeony,
                     open:0.56, glow:0xffa6c4, aura:0xdfa8ff,
                     desc:'A thousand silk skirts unfurling in the dark.',
                     motion:{shimmer:1.15, ripple:0.022, rippleS:0.75, byRing:true, bob:0.035, bobs:0.48} },
        rose:      { label:'Rose',            latin:'Rosa damascena',          build:buildRose,
                     open:0.5,  glow:0xff6688, aura:0xff8098,
                     desc:'Velvet and shadow, wound into a heart.',
                     motion:{ripple:0.03, rippleS:0.8, byRing:true, pulse:0.05, pulses:0.6, nz:0.03, nzs:0.35} },
        dahlia:    { label:'Dahlia',          latin:'Dahlia pinnata',          build:buildDahlia,
                     open:0.62, glow:0xffb070, aura:0xffc8a0,
                     desc:'A carved sunset, folded petal by petal.',
                     motion:{ripple:0.025, rippleS:1.0, byRing:true, shimmer:0.8} },
        orchid:    { label:'Orchid',          latin:'Phalaenopsis amabilis',   build:buildOrchid,
                     open:0.72, glow:0xffb8dd, aura:0xe8b8ff,
                     desc:'A moth of porcelain, paused mid-flight.',
                     motion:{ripple:0.028, rippleS:0.7, windF:0.6, nx:0.05, nxs:0.45, nz:0.04, nzs:0.38} },
        lotus:     { label:'Lotus',           latin:'Nelumbo nucifera',        build:buildLotus,
                     open:0.66, glow:0xffe0aa, aura:0x80e0c8,
                     desc:'Rising unstained from the sleeping water.',
                     motion:{ripple:0.035, rippleS:0.7, windF:0.5, bob:0.09, bobs:0.6, nx:0.03, nxs:0.4, shimmer:1.4, podPulse:true} },
        sunflower: { label:'Sunflower',       latin:'Helianthus annuus',       build:buildSunflower,
                     open:0.6,  glow:0xffcc44, aura:0xffd870,
                     desc:'It dreams of the sun, even at midnight.',
                     motion:{nx:0.05, nxs:0.32, bob:0.05, bobs:0.4, shimmer:0.7, ripple:0.02, rippleS:0.6, byRing:true} },
        cherry:    { label:'Cherry Blossom',  latin:'Cerasus serrulata',       build:buildCherry,
                     open:0.7,  glow:0xffc4d4, aura:0xffb8d0,
                     desc:'Five petals borrowed from a passing spring.',
                     motion:{ripple:0.05, rippleS:1.3, windF:1.2, nx:0.04, nxs:0.6, nz:0.05, nzs:0.5, shimmer:1.6} },
        morningglory:{ label:'Morning Glory', latin:'Ipomoea tricolor',        build:buildMorningGlory,
                     open:0.6,  glow:0x8fb0ff, aura:0x8fc4ff, glowBoost:1.2,
                     desc:'A trumpet of sky, saving its song for dawn.',
                     motion:{nx:0.05, nxs:0.4, nz:0.04, nzs:0.34, bob:0.05, bobs:0.5, podPulse:true} },
        cereus:    { label:'Night Cereus',    latin:'Epiphyllum oxypetalum',   build:buildCereus,
                     open:0.64, glow:0xdfe8ff, aura:0x9fb8ff, glowBoost:1.5,
                     desc:'Queen of the night — she blooms once, only for the moon.',
                     motion:{ripple:0.02, rippleS:0.5, windF:0.4, pulse:0.035, pulses:0.35, shimmer:1.2} },
        dicentra:  { label:'Bleeding Heart',  latin:'Dicentra spectabilis',    build:buildDicentra,
                     open:0.7,  glow:0xff9ab8, aura:0xff9ab8,
                     desc:'A branch of lockets, each holding a drop of light.',
                     motion:{nz:0.05, nzs:0.4, nx:0.03, nxs:0.33} },
        tulip:     { label:'Tulip',           latin:'Tulipa gesneriana',       build:buildTulip,
                     open:0.42, glow:0xffaa55, aura:0xffb070,
                     desc:'A goblet of ember and flame.',
                     motion:{nx:0.06, nxs:0.45, nz:0.05, nzs:0.38, bob:0.045, bobs:0.5, ripple:0.015, rippleS:0.55, windF:0.5} },
        lily:      { label:'Lily',            latin:'Lilium Stargazer',        build:buildLily,
                     open:0.58, glow:0xff9ab8, aura:0xff9ab8,
                     desc:'Freckled fire, flung wide open.',
                     motion:{nx:0.06, nxs:0.5, nz:0.05, nzs:0.42, bob:0.05, bobs:0.5, ripple:0.05, rippleS:0.9, windF:1, shimmer:1.8} },
        anemone:   { label:'Anemone',         latin:'Anemone coronaria',       build:buildAnemone,
                     open:0.62, glow:0xff5566, aura:0xff7788,
                     desc:'Scarlet windflower with a midnight eye.',
                     motion:{ripple:0.045, rippleS:1.1, windF:1.1, nx:0.05, nxs:0.55, nz:0.05, nzs:0.45, shimmer:1.3} },
        ranunculus:{ label:'Ranunculus',      latin:'Ranunculus asiaticus',    build:buildRanunculus,
                     open:0.6,  glow:0xffcf9a, aura:0xffcf9a,
                     desc:'A hundred layers of peach crêpe paper.',
                     motion:{ripple:0.028, rippleS:0.9, byRing:true, nz:0.03, nzs:0.4, shimmer:0.8} },
        dream:     { label:'✨ Dream',        latin:'Somnia mirabilis',        build:buildDream,
                     open:1.1, glow:0xffaaff, aura:0xff88cc,
                     desc:'Press ✨ to grow a flower that has never existed before.',
                     motion:{nx:0.05, nz:0.04, bob:0.05, pulse:0.02} },
        cindervane:{ label:'Cindervane',      latin:'Ferrocalyx ardens',       build:buildCindervane,
                     open:0.42, glow:0xff7a2a, aura:0xff4d1a, glowBoost:0.95, ringTint:0xff7038,
                     desc:'It cooled into metal, and went on burning anyway.',
                     motion:{shimmer:1.9, ripple:0.022, rippleS:1.5, byRing:true,
                             pulse:0.022, pulses:0.9, nx:0.04, nxs:0.4, nz:0.03, nzs:0.34} },
        ember:     { label:'Ember',           latin:'Flamma caerulea',         build:buildEmber,
                     open:0.66, glow:EMBER_GLOW, aura:0x3f7fe8,
                     desc:'A flame that forgot how to burn warm.',
                     motion:{nx:0.05, nxs:0.42, nz:0.04, nzs:0.36, bob:0.045, bobs:0.5,
                             ripple:0.022, rippleS:0.7, shimmer:1.2} }
    };
    const ORDER=['dream','seraphel','rimeglass','cindervane','ember','peony','rose','dahlia','orchid',
                 'lotus','sunflower','cherry','morningglory','cereus','dicentra','tulip','lily',
                 'anemone','ranunculus'];

    // ---------------- Ground aura ----------------
    let auraMat;
    (function(){
        const gc=document.createElement('canvas'); gc.width=512; gc.height=512;
        const x=gc.getContext('2d');
        const grad=x.createRadialGradient(256,256,0,256,256,256);
        grad.addColorStop(0,'rgba(215,196,238,0.44)');
        grad.addColorStop(0.42,'rgba(135,105,165,0.20)');
        grad.addColorStop(0.76,'rgba(60,48,88,0.06)');
        grad.addColorStop(1,'rgba(10,10,30,0)');
        x.fillStyle=grad; x.fillRect(0,0,512,512);
        // faint moonlit dew rings on the garden floor
        [96, 156, 212].forEach(function(rr, idx){
            x.strokeStyle='rgba(255,245,255,'+(0.055-idx*0.015)+')';
            x.lineWidth=1.5;
            x.beginPath(); x.arc(256,256,rr,0,Math.PI*2); x.stroke();
        });
        auraMat=new THREE.MeshPhongMaterial({map:new THREE.CanvasTexture(gc),transparent:true,opacity:0.65,side:THREE.DoubleSide,depthWrite:false});
        const gp=new THREE.Mesh(new THREE.PlaneGeometry(10.5,10.5),auraMat);
        gp.rotation.x=-Math.PI/2; gp.position.y=-4.0; gp.receiveShadow=true; scene.add(gp);
    })();

    // ---------------- Ambient particles ----------------
    const pcv=document.createElement('canvas'); pcv.width=64; pcv.height=64;
    const ptx=pcv.getContext('2d');
    const sg=ptx.createRadialGradient(32,32,0,32,32,30);
    sg.addColorStop(0,'rgba(255,255,255,1)');
    sg.addColorStop(0.35,'rgba(255,183,197,0.9)');
    sg.addColorStop(0.7,'rgba(255,153,170,0.32)');
    sg.addColorStop(1,'rgba(255,153,170,0)');
    ptx.fillStyle=sg; ptx.save(); ptx.translate(32,32); ptx.scale(1,0.7); ptx.translate(-32,-32);
    ptx.fillRect(0,0,64,64); ptx.restore();
    const petalSprite=new THREE.CanvasTexture(pcv);

    const fpCount=MOBILE?680:1100;
    const fpPos=new Float32Array(fpCount*3), fpVel=new Float32Array(fpCount),
          fpRad=new Float32Array(fpCount), fpAng=new Float32Array(fpCount);
    for(let i=0;i<fpCount;i++){
        const radius=2.2+Math.random()*4.8, angle=Math.random()*Math.PI*2;
        fpRad[i]=radius; fpAng[i]=angle;
        fpPos[i*3]=Math.cos(angle)*radius;
        fpPos[i*3+1]=-1.5+Math.random()*5.2;
        fpPos[i*3+2]=Math.sin(angle)*radius;
        fpVel[i]=0.5+Math.random();
    }
    const fpGeo=new THREE.BufferGeometry();
    fpGeo.setAttribute('position',new THREE.BufferAttribute(fpPos,3));
    scene.add(new THREE.Points(fpGeo,new THREE.PointsMaterial({
        map:petalSprite,color:0xffaacc,size:MOBILE?0.19:0.17,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})));

    function scatter(count,sx,sy,sz,yo){
        const p=new Float32Array(count*3);
        for(let i=0;i<count;i++){p[i*3]=(Math.random()-0.5)*sx;p[i*3+1]=(Math.random()-0.5)*sy+yo;p[i*3+2]=(Math.random()-0.5)*sz;}
        const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(p,3)); return g;
    }
    const starTex = (function(){
        const c=document.createElement('canvas'); c.width=c.height=64;
        const x=c.getContext('2d');
        const g=x.createRadialGradient(32,32,0,32,32,30);
        g.addColorStop(0,'rgba(255,255,255,1)');
        g.addColorStop(0.22,'rgba(255,255,255,0.82)');
        g.addColorStop(0.55,'rgba(255,255,255,0.16)');
        g.addColorStop(1,'rgba(255,255,255,0)');
        x.fillStyle=g; x.fillRect(0,0,64,64);
        // whisper of astronomical diffraction spikes
        x.strokeStyle='rgba(255,255,255,0.38)'; x.lineWidth=1.4;
        x.beginPath(); x.moveTo(32,6); x.lineTo(32,58); x.moveTo(6,32); x.lineTo(58,32); x.stroke();
        return new THREE.CanvasTexture(c);
    })();

    const glCount=MOBILE?860:1400, glGeo=scatter(glCount,7.5,4.5,7.5,0.5), glCol=new Float32Array(glCount*3);
    for(let i=0;i<glCount;i++){const r=Math.random();
        if(r<0.33){glCol[i*3]=1;glCol[i*3+1]=0.7;glCol[i*3+2]=0.8;}
        else if(r<0.66){glCol[i*3]=1;glCol[i*3+1]=0.8;glCol[i*3+2]=0.5;}
        else{glCol[i*3]=1;glCol[i*3+1]=1;glCol[i*3+2]=0.7;}}
    glGeo.setAttribute('color',new THREE.BufferAttribute(glCol,3));
    const glitter=new THREE.Points(glGeo,new THREE.PointsMaterial({
        map:softDotTex,size:MOBILE?0.076:0.068,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    scene.add(glitter);
    const pollen=new THREE.Points(scatter(MOBILE?560:900,8.4,4.0,8.4,0.8),new THREE.PointsMaterial({
        map:softDotTex,size:MOBILE?0.105:0.095,color:0xffaa77,transparent:true,opacity:0.82,depthWrite:false,blending:THREE.AdditiveBlending}));
    scene.add(pollen);
    const dust=new THREE.Points(scatter(MOBILE?440:700,6,3.5,6,0),new THREE.PointsMaterial({
        map:softDotTex,size:MOBILE?0.062:0.055,color:0xffccaa,transparent:true,opacity:0.78,depthWrite:false,blending:THREE.AdditiveBlending}));
    scene.add(dust);
    const starGeo=scatter(1500,130,80,100,0), starCol=new Float32Array(1500*3);
    for(let i=0;i<1500;i++){
        const r=Math.random(), b=0.55+Math.random()*0.45;
        if(r<0.28){ starCol[i*3]=0.76*b; starCol[i*3+1]=0.86*b; starCol[i*3+2]=1.0*b; }       // blue-white
        else if(r<0.55){ starCol[i*3]=1.0*b; starCol[i*3+1]=0.91*b; starCol[i*3+2]=0.76*b; }  // warm gold
        else if(r<0.72){ starCol[i*3]=1.0*b; starCol[i*3+1]=0.84*b; starCol[i*3+2]=0.90*b; }  // pale rose
        else{ starCol[i*3]=0.96*b; starCol[i*3+1]=0.98*b; starCol[i*3+2]=1.0*b; }             // silver white
    }
    starGeo.setAttribute('color',new THREE.BufferAttribute(starCol,3));
    const starMat=new THREE.PointsMaterial({map:starTex,size:0.28,vertexColors:true,transparent:true,opacity:0.62,depthWrite:false,blending:THREE.AdditiveBlending});
    const stars=new THREE.Points(starGeo,starMat); stars.position.z=-40; scene.add(stars);

    // ---------------- Milky Way band ----------------
    const milkyMat=new THREE.PointsMaterial({map:softDotTex,size:0.42,transparent:true,opacity:0.55,
        depthWrite:false,vertexColors:true,fog:false,blending:THREE.AdditiveBlending});
    (function(){
        const n=850,pos=new Float32Array(n*3),col=new Float32Array(n*3);
        const cA=new THREE.Color(0xbcc8ff),cB=new THREE.Color(0xffd9c0),cC=new THREE.Color(0x9fb0ff),tmp=new THREE.Color();
        for(let i=0;i<n;i++){
            const a=Math.random()*Math.PI*2, r=74+Math.random()*16;
            const g=(Math.random()+Math.random()+Math.random()-1.5)*4.6;   // gaussian-ish thickness
            pos[i*3]=Math.cos(a)*r; pos[i*3+1]=g; pos[i*3+2]=Math.sin(a)*r;
            tmp.copy(Math.random()<0.14?cB:(Math.random()<0.5?cA:cC)).multiplyScalar(0.5+Math.random()*0.5);
            col[i*3]=tmp.r; col[i*3+1]=tmp.g; col[i*3+2]=tmp.b;
        }
        const mg=new THREE.BufferGeometry();
        mg.setAttribute('position',new THREE.BufferAttribute(pos,3));
        mg.setAttribute('color',new THREE.BufferAttribute(col,3));
        const milky=new THREE.Points(mg,milkyMat);
        milky.rotation.set(0.42,0,0.62); scene.add(milky);
    })();

    // ---------------- Fireflies ----------------
    const fireflyTex=makeGlowTexture([[0,'rgba(255,255,220,1)'],[0.25,'rgba(220,255,140,0.85)'],
        [0.6,'rgba(160,220,80,0.22)'],[1,'rgba(120,200,60,0)']],64);
    const fireflies=[];
    for(let i=0;i<24;i++){
        const m=new THREE.SpriteMaterial({map:fireflyTex,transparent:true,depthWrite:false,
            blending:THREE.AdditiveBlending,opacity:0});
        const s=new THREE.Sprite(m);
        const f={s:s,m:m,cx:(Math.random()-0.5)*11,cy:-0.5+Math.random()*4.5,cz:(Math.random()-0.5)*11,
            ax:0.8+Math.random()*1.6, ay:0.4+Math.random()*0.9, az:0.8+Math.random()*1.6,
            fx:0.12+Math.random()*0.22, fy:0.16+Math.random()*0.28, fz:0.10+Math.random()*0.2,
            p1:Math.random()*Math.PI*2, p2:Math.random()*Math.PI*2, p3:Math.random()*Math.PI*2,
            bf:0.5+Math.random()*1.2, bp:Math.random()*Math.PI*2, sc:0.16+Math.random()*0.14};
        s.scale.setScalar(f.sc); scene.add(s); fireflies.push(f);
    }

    // ---------------- Ground mist ----------------
    const mistTex=(function(){
        const c=document.createElement('canvas'); c.width=256; c.height=64;
        const x=c.getContext('2d');
        for(let i=0;i<26;i++){
            const mx=44+Math.random()*168, my=20+Math.random()*26, mr=14+Math.random()*24;
            const g=x.createRadialGradient(mx,my,0,mx,my,mr);
            g.addColorStop(0,'rgba(190,170,220,0.16)'); g.addColorStop(1,'rgba(190,170,220,0)');
            x.fillStyle=g; x.beginPath(); x.arc(mx,my,mr,0,Math.PI*2); x.fill();
        }
        // fade the whole sheet to nothing at every edge — no visible borders, ever
        x.globalCompositeOperation='destination-in';
        const vg=x.createLinearGradient(0,0,0,64);
        vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(0.35,'rgba(0,0,0,1)');
        vg.addColorStop(0.75,'rgba(0,0,0,1)'); vg.addColorStop(1,'rgba(0,0,0,0)');
        x.fillStyle=vg; x.fillRect(0,0,256,64);
        const hg=x.createLinearGradient(0,0,256,0);
        hg.addColorStop(0,'rgba(0,0,0,0)'); hg.addColorStop(0.2,'rgba(0,0,0,1)');
        hg.addColorStop(0.8,'rgba(0,0,0,1)'); hg.addColorStop(1,'rgba(0,0,0,0)');
        x.fillStyle=hg; x.fillRect(0,0,256,64);
        return new THREE.CanvasTexture(c);
    })();
    const mists=[];
    for(let i=0;i<4;i++){
        const m=new THREE.Mesh(new THREE.PlaneGeometry(20,4.6),
            new THREE.MeshBasicMaterial({map:mistTex,transparent:true,opacity:0.2,depthWrite:false}));
        m.position.set((Math.random()-0.5)*6,-3.1+i*0.35,-2-i*1.6);
        mists.push({m:m,sp:0.08+Math.random()*0.08,ph:Math.random()*Math.PI*2});
        scene.add(m);
    }

    // ---------------- Grass (curved, tapered botanical blades) ----------------
    const grassTex=(function(){
        const c=document.createElement('canvas'); c.width=16; c.height=128;
        const x=c.getContext('2d');
        const g=x.createLinearGradient(0,128,0,0);
        g.addColorStop(0,'#0b1a0e'); g.addColorStop(0.55,'#214222'); g.addColorStop(0.88,'#3a6c3b'); g.addColorStop(1,'#5e9658');
        x.fillStyle=g; x.fillRect(0,0,16,128);
        return new THREE.CanvasTexture(c);
    })();
    const grassMat=new THREE.MeshBasicMaterial({map:grassTex,transparent:true,opacity:0.86,
        side:THREE.DoubleSide,depthWrite:false});
    // Tapered, gracefully arching grass blade (4 vertical segments, pointed tip)
    const bladeGeo=(function(){
        const segs=4, pos=[], uv=[], idx=[];
        for(let i=0;i<=segs;i++){
            const t=i/segs;
            const w=0.5*Math.pow(1-t, 0.85);
            const y=t;
            const z=t*t*0.24;     // gentle botanical droop
            if(i<segs){
                pos.push(-w,y,z,  w,y,z);
                uv.push(0,t,  1,t);
            } else {
                pos.push(0,y,z);
                uv.push(0.5,1);
            }
        }
        for(let i=0;i<segs-1;i++){
            const a=i*2, b=a+1, c=a+2, d=a+3;
            idx.push(a,b,d, a,d,c);
        }
        const tip=(segs-1)*2;
        idx.push(tip, tip+1, tip+2);
        const g=new THREE.BufferGeometry();
        g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));
        g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uv),2));
        g.setIndex(idx); g.computeVertexNormals(); return g;
    })();
    const GRASS_N=136;
    const grassInst=new THREE.InstancedMesh(bladeGeo,grassMat,GRASS_N);
    grassInst.frustumCulled=false;
    grassInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const blades=[], _bladeD=new THREE.Object3D(), _gCol=new THREE.Color();
    for(let i=0;i<GRASS_N;i++){
        const hgt=0.45+Math.random()*1.25;
        const wid=0.065+Math.random()*0.06;
        const a=Math.random()*Math.PI*2, rr=1.25+Math.random()*3.8;
        const rotY=Math.random()*Math.PI*2;
        blades.push({i:i,x:Math.cos(a)*rr,z:Math.sin(a)*rr,w:wid,h:hgt,rotY:rotY,
            ph:Math.random()*Math.PI*2,amp:0.06+Math.random()*0.11,base:(Math.random()-0.5)*0.24});
        _gCol.setHSL(0.30+(Math.random()-0.5)*0.07, 0.35+Math.random()*0.2, 0.72+Math.random()*0.28);
        grassInst.setColorAt(i, _gCol);
    }
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    scene.add(grassInst);

    // small etched marker rendered onto a leaf near the base — a keepsake for the curious
    (function(){
        const _k=7, _q=[110,39,106,110,116,116,39,126,104,114,114,114];
        function _u(a){var o='';for(var i=0;i<a.length;i++)o+=String.fromCharCode(a[i]^_k);return o;}
        const cv=document.createElement('canvas'); cv.width=512; cv.height=128;
        const cx=cv.getContext('2d');
        cx.clearRect(0,0,512,128);
        cx.font='italic 44px Georgia, serif';
        cx.textAlign='center'; cx.textBaseline='middle';
        cx.shadowColor='rgba(255,230,180,0.5)'; cx.shadowBlur=6;
        cx.fillStyle='rgba(255,238,206,0.92)';
        cx.fillText(_u(_q),256,64);
        const tx=new THREE.CanvasTexture(cv); tx.minFilter=THREE.LinearFilter;
        const mat=new THREE.MeshBasicMaterial({map:tx,transparent:true,opacity:0.0,
            depthWrite:false,depthTest:false,side:THREE.DoubleSide});
        const geo=new THREE.PlaneGeometry(0.9,0.225);
        const mk=new THREE.Mesh(geo,mat);
        // tuck it low on the ground near one grass clump, slightly tilted like it rests on a leaf
        mk.position.set(1.9,-3.86,1.35);
        mk.rotation.set(-1.05,0.5,0.08);
        mk.renderOrder=30;
        scene.add(mk);
        keepsakeMesh=mk;   // private closure reference for zoom-reveal
    })();

    // ---------------- Shooting stars ----------------
    const streakTex=(function(){
        const c=document.createElement('canvas'); c.width=256; c.height=32;
        const x=c.getContext('2d');
        const g=x.createLinearGradient(0,0,256,0);
        g.addColorStop(0,'rgba(255,255,255,0)'); g.addColorStop(0.75,'rgba(255,240,220,0.55)');
        g.addColorStop(0.97,'rgba(255,255,255,1)'); g.addColorStop(1,'rgba(255,255,255,0)');
        x.fillStyle=g; x.fillRect(0,11,256,10);
        return new THREE.CanvasTexture(c);
    })();
    const shooters=[];
    for(let i=0;i<2;i++){
        const m=new THREE.SpriteMaterial({map:streakTex,transparent:true,depthWrite:false,
            blending:THREE.AdditiveBlending,opacity:0,fog:false});
        const s=new THREE.Sprite(m); s.scale.set(7,0.8,1); scene.add(s);
        shooters.push({s:s,m:m,t:2,dur:1,x0:0,y0:0,z:-55,dx:0,dy:0,wait:5+i*8});
    }
    function launchShooter(sh){
        sh.x0=(Math.random()-0.5)*70; sh.y0=13+Math.random()*17; sh.z=-55-Math.random()*15;
        sh.dx=(Math.random()<0.5?-1:1)*(15+Math.random()*11); sh.dy=-(4+Math.random()*5);
        sh.dur=0.9+Math.random()*0.5; sh.t=0;
        sh.m.rotation=Math.atan2(sh.dy,sh.dx);
    }

    // ---------------- Stardust bursts ----------------
    const bursts=[];
    let burstFlash=0;
    function spawnBurst(strength){
        if(bursts.length>=6){
            const old=bursts.shift();
            scene.remove(old.p); old.g.dispose(); old.m.dispose();
        }
        strength=strength||1;
        const F=FLOWERS[currentFlower];
        const n=Math.round(80*strength), pos=new Float32Array(n*3), vel=[];
        for(let i=0;i<n;i++){
            pos[i*3]=0; pos[i*3+1]=0.6; pos[i*3+2]=0;
            const th=Math.random()*Math.PI*2, ph=Math.acos(2*Math.random()-1),
                  sp=(1.5+Math.random()*2.6)*strength;
            vel.push(new THREE.Vector3(Math.sin(ph)*Math.cos(th)*sp,
                (Math.cos(ph)*0.7+0.55)*sp, Math.sin(ph)*Math.sin(th)*sp));
        }
        const g=new THREE.BufferGeometry();
        g.setAttribute('position',new THREE.BufferAttribute(pos,3));
        const m=new THREE.PointsMaterial({map:petalSprite,color:F.glow,size:0.14,
            transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
        const p=new THREE.Points(g,m); scene.add(p);
        bursts.push({p:p,g:g,m:m,vel:vel,life:0});
        burstFlash=Math.min(1.4,burstFlash+strength);
        chime(true);
    }
    function toggleBloom(){
        bloomDir = -bloomDir;
        if(bloomDir>0){                 // reopening — celebrate with stardust
            spawnBurst(0.8);
        } else {                        // closing — a softer inward chime
            burstFlash=Math.min(1.4,burstFlash+0.4);
            chime(true);
        }
        toast(bloomDir>0 ? '✿ blooming' : '❀ closing');
    }
    function updateBursts(dt){
        for(let i=bursts.length-1;i>=0;i--){
            const b=bursts[i]; b.life+=dt;
            const arr=b.g.attributes.position.array;
            for(let k=0;k<b.vel.length;k++){
                const v=b.vel[k];
                arr[k*3]+=v.x*dt; arr[k*3+1]+=v.y*dt; arr[k*3+2]+=v.z*dt;
                v.y-=2.1*dt; v.multiplyScalar(0.988);
            }
            b.g.attributes.position.needsUpdate=true;
            b.m.opacity=Math.max(0,1-b.life/1.5);
            if(b.life>1.5){ scene.remove(b.p); b.g.dispose(); b.m.dispose(); bursts.splice(i,1); }
        }
    }

    // ---------------- Night chimes (generative, off by default) ----------------
    // =====================================================================
    // LUNA MOTHS
    // =====================================================================
    const mothGroup=new THREE.Group(); scene.add(mothGroup);
    const moths=[];
    (function(){
        // ---- wing painting -------------------------------------------------
        // canvas layout: left edge = hinge, right = tip, top = leading edge
        function tracePath(x,kind){
            x.beginPath();
            if(kind==='fore'){
                x.moveTo(6,54);
                x.bezierCurveTo(70,16, 168,8, 238,32);        // costal / leading edge
                x.bezierCurveTo(252,44, 248,64, 226,78);      // swept tip
                x.bezierCurveTo(190,100, 120,128, 46,128);    // trailing margin
                x.bezierCurveTo(22,128, 8,96, 6,54);
            } else {
                x.moveTo(8,40);
                x.bezierCurveTo(80,20, 158,38, 190,74);       // leading edge
                x.bezierCurveTo(214,98, 204,124, 180,138);    // outer lobe
                x.bezierCurveTo(196,168, 180,214, 156,244);   // long streaming tail
                x.bezierCurveTo(150,252, 140,248, 140,232);
                x.bezierCurveTo(146,190, 142,152, 120,132);   // back up the inner tail edge
                x.bezierCurveTo(80,126, 26,104, 8,40);
            }
            x.closePath();
        }
        function traceCostal(x,kind){
            x.beginPath();
            if(kind==='fore'){ x.moveTo(6,54); x.bezierCurveTo(70,16, 168,8, 238,32); }
            else { x.moveTo(8,40); x.bezierCurveTo(80,20, 158,38, 190,74); }
        }
        function eyespot(x,cx,cy,rx,ry,rot){
            x.save(); x.translate(cx,cy); x.rotate(rot);
            x.fillStyle='rgba(40,44,96,0.60)';
            x.beginPath(); x.ellipse(0,0,rx,ry,0,0,Math.PI*2); x.fill();
            x.fillStyle='rgba(196,214,255,0.42)';
            x.beginPath(); x.ellipse(0,0,rx*0.74,ry*0.74,0,0,Math.PI*2); x.fill();
            x.fillStyle='rgba(240,246,255,0.65)';
            x.beginPath(); x.ellipse(-rx*0.08,-ry*0.10,rx*0.42,ry*0.42,0,0,Math.PI*2); x.fill();
            x.globalCompositeOperation='destination-out';   // translucent window
            x.fillStyle='rgba(0,0,0,0.42)';
            x.beginPath(); x.ellipse(-rx*0.08,-ry*0.10,rx*0.34,ry*0.34,0,0,Math.PI*2); x.fill();
            x.globalCompositeOperation='source-over';
            x.restore();
        }
        function paintWing(kind){
            const CW=256, CH=(kind==='fore')?176:256;
            const c=document.createElement('canvas'); c.width=CW; c.height=CH;
            const x=c.getContext('2d');

            // 1. downy outer fuzz, drawn first so it sits behind the membrane
            x.save();
            tracePath(x,kind);
            x.shadowColor='rgba(188,214,255,0.8)'; x.shadowBlur=11;
            x.strokeStyle='rgba(188,214,255,0.45)'; x.lineWidth=3.5; x.stroke();
            x.restore();

            // 2. membrane
            tracePath(x,kind);
            const g=x.createLinearGradient(0,CH*0.22,CW,CH*0.86);
            g.addColorStop(0,'#f2f7ff'); g.addColorStop(0.30,'#cdddf8');
            g.addColorStop(0.68,'#9fbef0'); g.addColorStop(1,'#6f92da');
            x.fillStyle=g; x.fill();

            // 3. interior detail, clipped to the wing
            x.save(); tracePath(x,kind); x.clip();

            const sheen=x.createLinearGradient(CW*0.15,0,CW*0.95,CH);
            sheen.addColorStop(0,'rgba(255,255,255,0)');
            sheen.addColorStop(0.42,'rgba(210,232,255,0.30)');
            sheen.addColorStop(0.60,'rgba(170,205,255,0.18)');
            sheen.addColorStop(1,'rgba(255,255,255,0)');
            x.fillStyle=sheen; x.fillRect(0,0,CW,CH);

            traceCostal(x,kind);                       // dark indigo leading-edge margin
            x.strokeStyle='rgba(48,58,120,0.62)'; x.lineWidth=11; x.lineCap='round'; x.stroke();
            traceCostal(x,kind);
            x.strokeStyle='rgba(96,116,180,0.34)'; x.lineWidth=4; x.stroke();

            x.strokeStyle='rgba(70,104,168,0.28)'; x.lineWidth=1.6;
            const hinge = kind==='fore' ? [10,66] : [12,58];
            const tips  = kind==='fore' ? [[228,40],[224,66],[196,94],[140,118],[70,124]]
                                        : [[184,80],[176,116],[152,138],[146,196],[86,120]];
            for(let i=0;i<tips.length;i++){
                x.beginPath(); x.moveTo(hinge[0],hinge[1]);
                x.quadraticCurveTo(CW*0.42,hinge[1]-6,tips[i][0],tips[i][1]); x.stroke();
            }

            for(let i=0;i<70;i++){                     // powdery scales
                const sx=Math.random()*CW, sy=Math.random()*CH, sr=1+Math.random()*3.2;
                x.fillStyle=Math.random()<0.5?'rgba(255,255,255,0.10)':'rgba(110,140,205,0.10)';
                x.beginPath(); x.arc(sx,sy,sr,0,Math.PI*2); x.fill();
            }

            if(kind==='fore') eyespot(x,178,52,13,8.5,-0.34);
            else              eyespot(x,132,88,15,10,0.30);

            x.restore();

            // 4. crisp rim
            tracePath(x,kind);
            x.strokeStyle='rgba(66,122,96,0.5)'; x.lineWidth=2; x.stroke();

            const t=new THREE.CanvasTexture(c);
            t.encoding=THREE.sRGBEncoding; t.flipY=false; t.anisotropy=4;
            return t;
        }

        // ---- cambered wing surface ----------------------------------------
        // side = +1 builds a right wing (spans +X), -1 a true mirror (spans -X).
        // Mirroring the geometry keeps the leading edge at +Z on BOTH sides;
        // spinning a pivot 180 degrees would flip Z too and fly the wing backwards.
        function wingGeo(len,chord,zOff,camber,side){
            const g=new THREE.PlaneBufferGeometry(len,chord,12,8);
            g.rotateX(-Math.PI/2);                       // lie flat, span along X
            g.translate(side*len/2,0,zOff);              // hinge at the body
            const p=g.attributes.position;
            for(let i=0;i<p.count;i++){
                const s=Math.abs(p.getX(i))/len;         // 0 hinge -> 1 tip
                const cz=(p.getZ(i)-zOff)/chord;         // +0.5 leading, -0.5 trailing
                p.setY(i, -camber*s*s + camber*0.34*Math.sin(Math.PI*s) - cz*0.09*s*len);
            }
            p.needsUpdate=true;
            if(side<0){                                   // flip u so the paint mirrors too
                const uv=g.attributes.uv;
                for(let i=0;i<uv.count;i++) uv.setX(i,1-uv.getX(i));
                uv.needsUpdate=true;
            }
            g.computeVertexNormals();
            return g;
        }
        const FL=0.95, FC=FL*176/256, HL=0.74, HC=HL;
        const foreGeoR=wingGeo(FL,FC, 0.13,0.085, 1), foreGeoL=wingGeo(FL,FC, 0.13,0.085,-1);
        const hindGeoR=wingGeo(HL,HC,-0.21,0.070, 1), hindGeoL=wingGeo(HL,HC,-0.21,0.070,-1);
        const foreTex=paintWing('fore'), hindTex=paintWing('hind');
        function wingMat(tex){
            return new THREE.MeshPhongMaterial({map:tex, emissive:0x1f2f5c, emissiveMap:tex,
                emissiveIntensity:0.55, transparent:true, depthWrite:false,
                side:THREE.DoubleSide, shininess:16, specular:0x335544});
        }

        // ---- body ----------------------------------------------------------
        // furry pale-green body: tapered segmented abdomen, plump thorax, small head.
        const bodyMat=new THREE.MeshPhongMaterial({color:0xd8e2f6,emissive:0x242f48,shininess:14});
        const fuzzMat=new THREE.MeshPhongMaterial({color:0xe8effb,emissive:0x2e3a54,
            shininess:4, transparent:true, opacity:0.55});
        const antMat=new THREE.MeshPhongMaterial({color:0x7a5a2e,emissive:0x2c1e0c,shininess:8});
        const eyeMat=new THREE.MeshPhongMaterial({color:0x120a18,emissive:0x060309,shininess:60});

        // segmented abdomen: five tapering rings so it reads as a real insect gaster
        const abdSegGeo=[];
        for(let s=0;s<5;s++){
            const r=0.052-s*0.008;
            abdSegGeo.push(new THREE.SphereGeometry(r,8,6));
        }
        const thoraxGeo=new THREE.SphereGeometry(0.058,12,10);
        const collarGeo=new THREE.SphereGeometry(0.05,10,8);
        const headGeo=new THREE.SphereGeometry(0.032,8,6);
        const eyeGeo=new THREE.SphereGeometry(0.014,6,6);
        const fuzzGeo=new THREE.SphereGeometry(0.05,8,6);

        function buildAntenna(side){
            const grp=new THREE.Group();
            const shaft=new THREE.CatmullRomCurve3([
                new THREE.Vector3(0,0,0),             new THREE.Vector3(0.05*side,0.03,0.06),
                new THREE.Vector3(0.11*side,0.05,0.12), new THREE.Vector3(0.17*side,0.045,0.17)
            ]);
            grp.add(new THREE.Mesh(new THREE.TubeGeometry(shaft,14,0.007,5,false),antMat));
            const N=8;
            for(let i=1;i<=N;i++){
                const t=i/(N+1), base=shaft.getPoint(t), tan=shaft.getTangent(t);
                const perp=new THREE.Vector3(-tan.z,0,tan.x).normalize();
                const teethLen=0.058*(1-t*0.5);
                for(const dir of [1,-1]){
                    const tip=base.clone().add(perp.clone().multiplyScalar(dir*teethLen))
                                          .add(new THREE.Vector3(0,0.003,0));
                    const seg=new THREE.CatmullRomCurve3([base.clone(),base.clone().lerp(tip,0.55),tip]);
                    grp.add(new THREE.Mesh(new THREE.TubeGeometry(seg,3,0.0022,4,false),antMat));
                }
            }
            return grp;
        }

        const gTex=makeGlowTexture([[0,'rgba(200,220,255,0.45)'],[0.4,'rgba(150,185,255,0.14)'],
            [1,'rgba(120,160,255,0)']],128);

        for(let i=0;i<4;i++){
            const g=new THREE.Group();

            const body=new THREE.Group();
            // abdomen segments marching back from the thorax, tapering and dipping
            for(let s=0;s<abdSegGeo.length;s++){
                const seg=new THREE.Mesh(abdSegGeo[s],bodyMat);
                seg.position.set(0,-0.004*s,-0.05-s*0.052);
                seg.scale.z=1.25;
                body.add(seg);
            }
            const thx=new THREE.Mesh(thoraxGeo,bodyMat); thx.position.set(0,0.006,0.03);
            thx.scale.set(1.05,0.95,1.15); body.add(thx);
            const collar=new THREE.Mesh(collarGeo,bodyMat); collar.position.set(0,0.004,0.085);
            collar.scale.set(1,0.8,0.8); body.add(collar);
            // downy fuzz over the thorax — a couple of soft translucent shells
            const f1=new THREE.Mesh(fuzzGeo,fuzzMat); f1.position.set(0,0.012,0.04);
            f1.scale.set(1.35,1.15,1.5); body.add(f1);
            const head=new THREE.Mesh(headGeo,bodyMat); head.position.set(0,0.006,0.125); body.add(head);
            const eR=new THREE.Mesh(eyeGeo,eyeMat); eR.position.set(0.02,0.006,0.14); body.add(eR);
            const eL=new THREE.Mesh(eyeGeo,eyeMat); eL.position.set(-0.02,0.006,0.14); body.add(eL);
            const aR=buildAntenna(1);  aR.position.set(0.012,0.02,0.145); body.add(aR);
            const aL=buildAntenna(-1); aL.position.set(-0.012,0.02,0.145); body.add(aL);
            g.add(body);

            // one pivot per wing so the hindwings can lag behind the forewings
            const mf=wingMat(foreTex), mh=wingMat(hindTex);
            const tint=0.58+Math.random()*0.10, lum=0.82+Math.random()*0.12;
            mf.color.setHSL(tint,0.42,lum); mh.color.copy(mf.color);

            const pFR=new THREE.Group(), pFL=new THREE.Group();
            const pHR=new THREE.Group(), pHL=new THREE.Group();
            const fwR=new THREE.Mesh(foreGeoR,mf), fwL=new THREE.Mesh(foreGeoL,mf);
            const hwR=new THREE.Mesh(hindGeoR,mh), hwL=new THREE.Mesh(hindGeoL,mh);
            pFR.add(fwR); pFL.add(fwL); pHR.add(hwR); pHL.add(hwL);
            g.add(pFR); g.add(pFL); g.add(pHR); g.add(pHL);

            const gl=new THREE.Sprite(new THREE.SpriteMaterial({map:gTex,transparent:true,
                depthWrite:false,blending:THREE.AdditiveBlending,opacity:0.16}));
            gl.scale.setScalar(0.7); g.add(gl);

            g.scale.setScalar(0.55+Math.random()*0.25);
            mothGroup.add(g);
            moths.push({g:g, body:body, pFR:pFR, pFL:pFL, pHR:pHR, pHL:pHL,
                fwR:fwR, fwL:fwL, hwR:hwR, hwL:hwL, mf:mf, mh:mh, baseTint:tint,
                t0:Math.random()*100, spd:0.16+Math.random()*0.12,
                r:3.5+Math.random()*2.2, h:0.8+Math.random()*1.6,
                fl:8+Math.random()*4, bank:-0.20-Math.random()*0.14});
        }
    })();
    // recolor moth wings to harmonize with the current flower; each moth keeps
    // a little of its own hue so the flock doesn't look uniform.
    const _mothCol=new THREE.Color(), _mothHSL={h:0,s:0,l:0};
    function tintMoths(hexColor){
        _mothCol.set(hexColor); _mothCol.getHSL(_mothHSL);
        for(let i=0;i<moths.length;i++){
            const mo=moths[i];
            if(!mo.mf) continue;
            // blend flower hue with the moth's own base tint; lift luminance so wings stay luminous
            const h=(_mothHSL.h + (mo.baseTint-0.58)*0.35 + 1)%1;
            const s=Math.min(0.6, 0.30+_mothHSL.s*0.5);
            const l=0.66+ (i%3)*0.05;
            mo.mf.color.setHSL(h,s,l); mo.mh.color.copy(mo.mf.color);
            const em=new THREE.Color().setHSL(h,Math.min(0.7,s+0.15),0.22);
            mo.mf.emissive.copy(em); mo.mh.emissive.copy(em);
        }
    }
    function updateMoths(ts){
        if(!mothGroup.visible) return;
        for(let i=0;i<moths.length;i++){
            const mo=moths[i], ang=mo.t0+ts*mo.spd;
            const wob=Math.sin(ts*0.33+mo.t0)*0.8;
            const ny=mo.h+Math.sin(ts*0.8+mo.t0*2)*0.55+Math.sin(ts*2.1+mo.t0)*0.1;
            mo.g.position.set(Math.cos(ang)*mo.r+wob, ny, Math.sin(ang)*mo.r*0.8);
            const a2=ang+0.14;
            mo.g.lookAt(Math.cos(a2)*mo.r+wob, ny+Math.sin(ts*0.8+mo.t0*2)*0.06, Math.sin(a2)*mo.r*0.8);

            // wingbeat: time-warped so the downstroke snaps and the recovery drifts
            const ph=ts*mo.fl+mo.t0*3;
            const warp=ph+0.45*Math.sin(ph);
            const flap=Math.sin(warp), hind=Math.sin(warp-0.55);
            const foreA=0.42+flap*0.90, hindA=0.30+hind*0.70;
            mo.pFR.rotation.z= foreA; mo.pFL.rotation.z=-foreA;   // mirrored spans, mirrored lift
            mo.pHR.rotation.z= hindA; mo.pHL.rotation.z=-hindA;
            const twist=Math.cos(warp)*0.30;            // feathering through the stroke
            mo.fwR.rotation.x=twist;      mo.fwL.rotation.x=twist;
            mo.hwR.rotation.x=twist*0.65; mo.hwL.rotation.x=twist*0.65;
            mo.body.position.y=-flap*0.022;             // body bobs against the beat
            mo.g.rotateZ(mo.bank+Math.sin(ts*0.6+mo.t0)*0.12);   // bank into the turn
        }
    }

    // =====================================================================
    // WEATHER — rain, snow, aurora, lightning
    // =====================================================================
    let weatherNow='midnight', fireflyMul=1, flashV=0, thunderWait=9, tSec=0;
    let rainBed=null, windBed=null, noiseRef=null;
    const flashEl=document.getElementById('flash');

    const rainCount=430, rainVel=new Float32Array(rainCount);
    const rainGeo=new THREE.BufferGeometry();
    (function(){
        const p=new Float32Array(rainCount*3);
        for(let i=0;i<rainCount;i++){
            p[i*3]=-24+Math.random()*48; p[i*3+1]=-4+Math.random()*28; p[i*3+2]=-24+Math.random()*24;
            rainVel[i]=17+Math.random()*11;
        }
        rainGeo.setAttribute('position',new THREE.BufferAttribute(p,3));
    })();
    const rainPts=(function(){
        const rc=document.createElement('canvas'); rc.width=8; rc.height=64;
        const rx=rc.getContext('2d'); const rg=rx.createLinearGradient(0,0,0,64);
        rg.addColorStop(0,'rgba(200,225,255,0)'); rg.addColorStop(0.35,'rgba(205,228,255,0.85)');
        rg.addColorStop(0.75,'rgba(190,215,255,0.5)'); rg.addColorStop(1,'rgba(180,205,255,0)');
        rx.fillStyle=rg; rx.fillRect(3,0,2,64);
        const pts=new THREE.Points(rainGeo,new THREE.PointsMaterial({
            map:new THREE.CanvasTexture(rc), size:0.9, transparent:true, opacity:0.36,
            depthWrite:false, blending:THREE.AdditiveBlending, color:0x9fc4ef}));
        pts.frustumCulled=false; pts.visible=false; scene.add(pts); return pts;
    })();

    const snowCount=260, snowVel=new Float32Array(snowCount);
    const snowGeo=new THREE.BufferGeometry();
    (function(){
        const p=new Float32Array(snowCount*3);
        for(let i=0;i<snowCount;i++){
            p[i*3]=-20+Math.random()*40; p[i*3+1]=-4+Math.random()*24; p[i*3+2]=-20+Math.random()*18;
            snowVel[i]=0.55+Math.random()*0.85;
        }
        snowGeo.setAttribute('position',new THREE.BufferAttribute(p,3));
    })();
    const snowPts=new THREE.Points(snowGeo,new THREE.PointsMaterial({
        map:makeGlowTexture([[0,'rgba(255,255,255,0.95)'],[0.5,'rgba(230,240,255,0.5)'],
            [1,'rgba(220,235,255,0)']],64),
        size:0.14, transparent:true, opacity:0.8, depthWrite:false,
        blending:THREE.AdditiveBlending, color:0xdfe8f8}));
    snowPts.frustumCulled=false; snowPts.visible=false; scene.add(snowPts);

    // expanding ground puddles / ripples during Rainfall
    const rippleGroup=new THREE.Group(); rippleGroup.visible=false; scene.add(rippleGroup);
    const rainRipples=[];
    (function(){
        const rg=new THREE.RingGeometry(0.42, 0.48, 32); rg.rotateX(-Math.PI/2);
        for(let i=0;i<14;i++){
            const rm=new THREE.MeshBasicMaterial({color:0xa8ccf4,transparent:true,opacity:0,
                side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
            const m=new THREE.Mesh(rg,rm);
            const a=Math.random()*Math.PI*2, r=0.5+Math.random()*4.2;
            m.position.set(Math.cos(a)*r,-3.97,Math.sin(a)*r);
            rippleGroup.add(m);
            rainRipples.push({m:m,mat:rm,t:Math.random(),dur:0.9+Math.random()*0.8,maxS:0.9+Math.random()*1.1});
        }
    })();

    const auroraMat=new THREE.ShaderMaterial({
        transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
        uniforms:{uT:{value:0}},
        vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader:[
            'uniform float uT; varying vec2 vUv;',
            'float band(vec2 uv, float sd){',
            '  float y=0.40+0.15*sin(uv.x*3.1+uT*0.21+sd*6.0)+0.09*sin(uv.x*6.7-uT*0.15+sd*2.7);',
            '  float w=0.078+0.042*sin(uv.x*4.3+sd*1.9+uT*0.07);',
            '  float d=(uv.y-y)/w;',
            // sharper lower curtain edge, softer upward fade like real polar aurora
            '  float i=exp(-d*d*(uv.y<y?2.1:0.72));',
            '  float rays=0.62+0.24*sin(uv.x*26.0+uT*0.85+sd*4.0)+0.14*sin(uv.x*58.0-uT*1.35+sd*9.0);',
            '  i*=rays;',
            '  i*=smoothstep(0.0,0.12,uv.x)*smoothstep(1.0,0.88,uv.x);',
            '  i*=smoothstep(0.0,0.10,uv.y)*smoothstep(1.0,0.72,uv.y);',
            '  return i; }',
            'void main(){',
            '  float b1=band(vUv,0.0), b2=band(vUv+vec2(0.11,0.10),1.7), b3=band(vUv-vec2(0.16,0.07),3.4);',
            '  float a=b1*0.88+b2*0.62+b3*0.46;',
            '  vec3 col=mix(vec3(0.10,0.96,0.58),vec3(0.24,0.62,1.0),clamp(vUv.y*1.45-0.15,0.0,1.0));',
            '  col=mix(col,vec3(0.76,0.34,0.98),clamp((vUv.x-0.50)*1.5+b2*0.25,0.0,1.0)*0.55);',
            '  float v=a*0.82;',
            '  gl_FragColor=vec4(col*v,v); }'].join('\n')});
    const aurora=new THREE.Mesh(new THREE.PlaneBufferGeometry(170,54,1,1),auroraMat);
    aurora.position.set(0,27,-72); aurora.rotation.x=-0.06; aurora.visible=false; scene.add(aurora);

    const WEATHERS={
        midnight:{icon:'☾',name:'Midnight',fog:0x0a0a1f,fogD:0.0032,amb:0.58,hemi:0.34,mainI:1.15,moonI:0.28,moonOp:1,   stars:1,   fire:1,   moths:true },
        aurora:  {icon:'∿',name:'Aurora',  fog:0x071018,fogD:0.0028,amb:0.55,hemi:0.40,mainI:1.08,moonI:0.20,moonOp:0.85,stars:0.85,fire:1,   moths:true },
        snow:    {icon:'❆',name:'Snowfall',fog:0x0f1422,fogD:0.0060,amb:0.56,hemi:0.40,mainI:1.02,moonI:0.42,moonOp:0.9, stars:0.3, fire:0.22,moths:false},
        rain:    {icon:'☂',name:'Rainfall',fog:0x090d16,fogD:0.0072,amb:0.46,hemi:0.26,mainI:0.82,moonI:0.10,moonOp:0.2, stars:0,   fire:0,   moths:false}
    };
    const WORDER=['midnight','aurora','snow','rain'];

    function makeSkyTexture(mood){
        const sc=document.createElement('canvas'); sc.width=512; sc.height=1024;
        const sx=sc.getContext('2d');
        const stopsMap={
            midnight:['#04030d','#0a0922','#191036','#2c1440','#3a1a40'],
            aurora:  ['#020610','#05101f','#0a1e30','#103041','#0d2a36'],
            snow:    ['#070a16','#0d1326','#161f38','#212e4c','#2a3a5c'],
            rain:    ['#04050a','#090c13','#10141d','#171b26','#1e222e']
        };
        const st=stopsMap[mood]||stopsMap.midnight;
        const sg=sx.createLinearGradient(0,0,0,1024);
        sg.addColorStop(0,st[0]); sg.addColorStop(0.42,st[1]); sg.addColorStop(0.72,st[2]);
        sg.addColorStop(0.9,st[3]); sg.addColorStop(1,st[4]);
        sx.fillStyle=sg; sx.fillRect(0,0,512,1024);
        if(mood!=='rain'){
            const hueSet= mood==='aurora'?['60,190,160','80,120,200']
                       : mood==='snow'  ?['150,170,220','120,140,200']
                       : ['170,90,210','90,100,220'];
            const nN=mood==='snow'?16:30;
            for(let i=0;i<nN;i++){
                const nx=Math.random()*512, ny=160+Math.random()*680, nr=60+Math.random()*150;
                const ng=sx.createRadialGradient(nx,ny,0,nx,ny,nr);
                ng.addColorStop(0,'rgba('+hueSet[i%2]+',0.055)'); ng.addColorStop(1,'rgba(0,0,0,0)');
                sx.fillStyle=ng; sx.beginPath(); sx.arc(nx,ny,nr,0,Math.PI*2); sx.fill();
            }
        } else {
            for(let i=0;i<14;i++){   // heavy cloud bellies
                const cy=120+Math.random()*500, cxp=Math.random()*512, cw2=120+Math.random()*200;
                const cg=sx.createRadialGradient(cxp,cy,0,cxp,cy,cw2);
                cg.addColorStop(0,'rgba(8,10,16,0.5)'); cg.addColorStop(1,'rgba(0,0,0,0)');
                sx.fillStyle=cg; sx.beginPath(); sx.ellipse(cxp,cy,cw2,cw2*0.35,0,0,Math.PI*2); sx.fill();
            }
        }
        const t=new THREE.CanvasTexture(sc); t.encoding=THREE.sRGBEncoding; return t;
    }

    function applyWeatherAudio(k){ /* single-track mode: weather does not alter sound */ }
    function thunderSfx(){ /* single-track mode: no synth thunder */ }

    const _targetFogCol = new THREE.Color(0x0a0a1f);
    function setWeather(key,silent){
        weatherNow=key; const W=WEATHERS[key];
        _targetFogCol.setHex(W.fog);
        if(silent){
            scene.fog.color.setHex(W.fog); scene.fog.density=W.fogD;
            scene.background.setHex(W.fog);
            ambLight.intensity=W.amb; hemiLight.intensity=W.hemi; mainLight.intensity=W.mainI;
            moonLight.intensity=W.moonI; moon.material.opacity=W.moonOp;
        }
        const old=skyMat.map; skyMat.map=makeSkyTexture(key); skyMat.needsUpdate=true;
        if(old&&old.dispose) old.dispose();
        starMat.opacity=W.stars*0.62; milkyMat.opacity=W.stars*0.55;
        stars.visible=W.stars>0;
        fireflyMul=W.fire;
        mothGroup.visible=W.moths;
        rainPts.visible=(key==='rain'); rippleGroup.visible=(key==='rain');
        snowPts.visible=(key==='snow'); aurora.visible=(key==='aurora');
        if(key!=='rain'){ flashV=0; flashEl.style.opacity='0'; thunderWait=6+Math.random()*8; }
        for(let i=0;i<shooters.length;i++){ if(key==='rain'){ shooters[i].t=1; shooters[i].m.opacity=0; } }
        if(typeof updateWeatherUI==='function') updateWeatherUI(key, W);
        applyWeatherAudio(key);
        if(!silent) toast(W.icon+'  '+W.name);
    }
    function cycleWeather(){ setWeather(WORDER[(WORDER.indexOf(weatherNow)+1)%WORDER.length]); }

    function updateWeather(dt,ts){
        const W=WEATHERS[weatherNow], k=1-Math.exp(-dt*3.2);
        scene.fog.color.lerp(_targetFogCol, k);
        scene.background.copy(scene.fog.color);
        scene.fog.density+=(W.fogD-scene.fog.density)*k;
        ambLight.intensity+=(W.amb-ambLight.intensity)*k;
        hemiLight.intensity+=(W.hemi-hemiLight.intensity)*k;
        mainLight.intensity+=(W.mainI-mainLight.intensity)*k;
        moon.material.opacity+=(W.moonOp-moon.material.opacity)*k;

        if(weatherNow==='rain'){
            const rp=rainGeo.attributes.position.array;
            for(let i=0;i<rainCount;i++){
                const ix=i*3;
                rp[ix+1]-=rainVel[i]*dt; rp[ix]+=5.5*dt;
                if(rp[ix+1]<-4){ rp[ix+1]=20+Math.random()*6; rp[ix]=-24+Math.random()*48; rp[ix+2]=-24+Math.random()*24; }
            }
            rainGeo.attributes.position.needsUpdate=true;
            for(let i=0;i<rainRipples.length;i++){
                const rr=rainRipples[i];
                rr.t+=dt/rr.dur;
                if(rr.t>=1){
                    rr.t=0;
                    const a=Math.random()*Math.PI*2, d=0.45+Math.random()*4.4;
                    rr.m.position.set(Math.cos(a)*d,-3.97,Math.sin(a)*d);
                }
                const sc=0.15+rr.t*rr.maxS;
                rr.m.scale.setScalar(sc);
                rr.mat.opacity=Math.sin(rr.t*Math.PI)*(1-rr.t)*0.32;
            }
            thunderWait-=dt;
            if(thunderWait<=0){ flashV=1; thunderWait=7+Math.random()*13; thunderSfx(); }
        }
        if(weatherNow==='snow'){
            const sp=snowGeo.attributes.position.array;
            for(let i=0;i<snowCount;i++){
                const ix=i*3;
                sp[ix+1]-=snowVel[i]*dt; sp[ix]+=Math.sin(ts*0.7+i*1.7)*0.25*dt;
                if(sp[ix+1]<-4){ sp[ix+1]=16+Math.random()*6; sp[ix]=-20+Math.random()*40; sp[ix+2]=-20+Math.random()*18; }
            }
            snowGeo.attributes.position.needsUpdate=true;
        }
        if(weatherNow==='aurora') auroraMat.uniforms.uT.value=ts;
        if(flashV>0){
            flashV=Math.max(0,flashV-dt*2.6);
            flashEl.style.opacity=(flashV*flashV*0.85).toFixed(3);
        }
        moonLight.intensity+=(W.moonI+flashV*1.2-moonLight.intensity)*Math.min(1,dt*10);
    }

    /* ---------------- Soundtrack ----------------
       One looping track served from public/audio/ (listed in
       NIGHT_AUDIO_SOURCES at the top of the page). This is a plain
       <audio> element faded with script rather than a Web Audio graph:
       iOS suspends AudioContexts aggressively and installed PWAs get
       backgrounded a lot, and a single stereo file needs neither. */
    const AUDIO_FADE_MS=1200;
    let audioOn=false, trackEl=null, fadeTimer=0, trackDead=false;

    function initAudio(){
        if(trackEl) return;
        trackEl=new Audio();
        trackEl.loop=true; trackEl.preload='auto'; trackEl.volume=0;
        trackEl.setAttribute('playsinline','');   // keep iOS from going fullscreen

        let failures=0;
        NIGHT_AUDIO_SOURCES.forEach(function(s){
            const el=document.createElement('source');
            el.src=s.src; if(s.type) el.type=s.type;
            // When a <source> list is exhausted the media element stays silent:
            // it fires no error and play() never settles. So count the dead
            // sources here — this is the only reliable "no track" signal.
            el.addEventListener('error',function(){
                if(++failures>=NIGHT_AUDIO_SOURCES.length) noTrack();
            });
            trackEl.appendChild(el);
        });
        // a file that loads but will not decode does reach the element
        trackEl.addEventListener('error',noTrack);

        // in the document rather than detached: iOS is markedly more reliable
        // about resuming playback that way after the app is backgrounded
        trackEl.hidden=true; trackEl.style.display='none';
        document.body.appendChild(trackEl);
        trackEl.load();
    }

    function soundOff(){
        audioOn=false;
        if(soundBtn){ soundBtn.classList.remove('on'); soundBtn.setAttribute('data-tip','Night soundtrack'); }
    }
    // no file dropped into public/audio/ yet, or none the browser can decode
    function noTrack(){
        trackDead=true;
        soundOff();
        toast('♪ no soundtrack installed');
    }

    function fadeTo(target){
        clearInterval(fadeTimer);
        if(!trackEl) return;
        const from=trackEl.volume, t0=performance.now();
        fadeTimer=setInterval(function(){
            if(!trackEl){ clearInterval(fadeTimer); return; }
            const k=Math.min(1,(performance.now()-t0)/AUDIO_FADE_MS);
            trackEl.volume=Math.max(0,Math.min(1,from+(target-from)*k));
            if(k>=1){
                clearInterval(fadeTimer);
                if(target<=0) trackEl.pause();
            }
        },40);
    }

    // synth voices removed — kept as a no-op so existing call sites stay valid
    function chime(force){}

    function setAudio(on){
        audioOn=on;
        initAudio();
        if(!trackEl) return;
        if(!on){ fadeTo(0); return; }
        // already known to be sourceless: report it now, while the click
        // handler can still read audioOn back off the button
        if(trackDead){ noTrack(); return; }
        const target=Math.max(0,Math.min(1,NIGHT_AUDIO_VOLUME));
        // must stay inside the click gesture or mobile autoplay policy blocks it
        const p=trackEl.play();
        if(!p||!p.then){ fadeTo(target); return; }
        p.then(function(){ fadeTo(target); }).catch(function(err){
            // a blocked gesture is not a missing file — say the right thing
            if(err&&err.name==='NotAllowedError'){ soundOff(); toast('♪ tap again to begin'); }
            else noTrack();
        });
    }

    // ---------------- Interactive drag stardust trail (zero-allocation ring buffer) ----------------
    const TRAIL_N = 72;
    const trailPos = new Float32Array(TRAIL_N * 3);
    const trailVel = new Float32Array(TRAIL_N * 3);
    const trailLife = new Float32Array(TRAIL_N);
    for (let i = 0; i < TRAIL_N; i++) trailPos[i * 3 + 1] = -999;
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    const trailMat = new THREE.PointsMaterial({
        map: softDotTex, size: 0.16, color: 0xffd0e4, transparent: true, opacity: 0.78,
        depthWrite: false, blending: THREE.AdditiveBlending
    });
    const trailPts = new THREE.Points(trailGeo, trailMat);
    trailPts.frustumCulled = false;
    scene.add(trailPts);
    let trailHead = 0, trailCool = 0;
    const _rayV = new THREE.Vector3();
    function emitTrail(clientX, clientY) {
        if (trailCool > 0) return;
        trailCool = 0.022;
        const ndcX = (clientX / Math.max(1, w)) * 2 - 1;
        const ndcY = -(clientY / Math.max(1, h)) * 2 + 1;
        _rayV.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position).normalize();
        const dist = Math.max(2.5, currentZoom * 0.72);
        const px = camera.position.x + _rayV.x * dist + (Math.random() - 0.5) * 0.28;
        const py = camera.position.y + _rayV.y * dist + (Math.random() - 0.5) * 0.28;
        const pz = camera.position.z + _rayV.z * dist + (Math.random() - 0.5) * 0.28;
        const i = trailHead; trailHead = (trailHead + 1) % TRAIL_N;
        trailPos[i * 3] = px; trailPos[i * 3 + 1] = py; trailPos[i * 3 + 2] = pz;
        trailVel[i * 3] = (Math.random() - 0.5) * 0.45;
        trailVel[i * 3 + 1] = 0.35 + Math.random() * 0.45;
        trailVel[i * 3 + 2] = (Math.random() - 0.5) * 0.45;
        trailLife[i] = 1.0;
        trailGeo.attributes.position.needsUpdate = true;
    }
    function updateTrail(dt) {
        if (trailCool > 0) trailCool -= dt;
        let dirty = false;
        for (let i = 0; i < TRAIL_N; i++) {
            if (trailLife[i] <= 0) continue;
            trailLife[i] -= dt * 0.85;
            if (trailLife[i] <= 0) {
                trailPos[i * 3 + 1] = -999;
            } else {
                trailPos[i * 3]     += trailVel[i * 3] * dt;
                trailPos[i * 3 + 1] += trailVel[i * 3 + 1] * dt;
                trailPos[i * 3 + 2] += trailVel[i * 3 + 2] * dt;
                trailVel[i * 3] *= 0.97; trailVel[i * 3 + 2] *= 0.97;
            }
            dirty = true;
        }
        if (dirty) trailGeo.attributes.position.needsUpdate = true;
    }

    // ---------------- Interaction (damped orbit inertia + gentle parallax) ----------------
    let dragging=false,lastX=0,lastY=0,rotY=0,rotX=0.2,targetRotY=0,targetRotX=0.2,
        velY=0,velX=0,hoverX=0,hoverY=0,targetZoom=11.5,currentZoom=11.5,
        pinchStart=0,pinchZoom=11.5,idle=0,time=0,
        tapX=0,tapY=0,tapT=0,tapPinch=false,tapMoved=false,windKick=0,lastRecenter=0,lastTapEnd=0;
    canvas.addEventListener('mousedown',function(e){dragging=true;lastX=e.clientX;lastY=e.clientY;
        velY=0;velX=0;tapX=e.clientX;tapY=e.clientY;tapT=performance.now();canvas.style.cursor='grabbing';});
    window.addEventListener('mousemove',function(e){
        if(!MOBILE){
            hoverX=(e.clientX/Math.max(1,w)-0.5)*2;
            hoverY=(e.clientY/Math.max(1,h)-0.5)*2;
        }
        if(!dragging)return;
        const dx=(e.clientX-lastX)*0.0085, dy=(e.clientY-lastY)*0.0058;
        targetRotY+=dx; targetRotX=Math.max(-0.62,Math.min(1.22,targetRotX+dy));
        velY=dx*0.55; velX=dy*0.45;
        windKick=Math.min(1,windKick+Math.hypot(e.clientX-lastX,e.clientY-lastY)*0.004);
        emitTrail(e.clientX, e.clientY);
        lastX=e.clientX; lastY=e.clientY; idle=0;});
    window.addEventListener('mouseup',function(e){
        if(dragging && performance.now()-tapT<350 && Math.hypot(e.clientX-tapX,e.clientY-tapY)<7
           && performance.now()-lastRecenter>320){ toggleBloom(); updateHintBar(); }
        dragging=false;canvas.style.cursor='grab';});
    function recenterView(){ targetRotX=0.2; targetRotY=0; velX=0; velY=0; targetZoom=11.5; idle=0; lastRecenter=performance.now(); toast('✧ recentered'); }
    canvas.addEventListener('dblclick',recenterView);
    canvas.addEventListener('touchstart',function(e){e.preventDefault();dragging=true;
        velY=0;velX=0;lastX=e.touches[0].clientX;lastY=e.touches[0].clientY;
        tapX=lastX;tapY=lastY;tapT=performance.now();tapMoved=false;tapPinch=(e.touches.length===2);
        if(e.touches.length===2){const dx=e.touches[0].clientX-e.touches[1].clientX,dy=e.touches[0].clientY-e.touches[1].clientY;
            pinchStart=Math.hypot(dx,dy);pinchZoom=currentZoom;}},{passive:false});
    window.addEventListener('touchmove',function(e){
        if(e.touches.length===2){tapPinch=true;const dx=e.touches[0].clientX-e.touches[1].clientX,dy=e.touches[0].clientY-e.touches[1].clientY;
            targetZoom=Math.max(1.8,Math.min(18,pinchZoom*(Math.hypot(dx,dy)/pinchStart)));e.preventDefault();return;}
        if(!dragging)return;
        if(Math.hypot(e.touches[0].clientX-tapX,e.touches[0].clientY-tapY)>8) tapMoved=true;
        const dx=(e.touches[0].clientX-lastX)*0.0085, dy=(e.touches[0].clientY-lastY)*0.0058;
        targetRotY+=dx; targetRotX=Math.max(-0.62,Math.min(1.22,targetRotX+dy));
        velY=dx*0.55; velX=dy*0.45;
        windKick=Math.min(1,windKick+Math.hypot(e.touches[0].clientX-lastX,e.touches[0].clientY-lastY)*0.004);
        emitTrail(e.touches[0].clientX, e.touches[0].clientY);
        lastX=e.touches[0].clientX; lastY=e.touches[0].clientY; idle=0; e.preventDefault();},{passive:false});
    window.addEventListener('touchend',function(){
        if(dragging && !tapPinch && !tapMoved && performance.now()-tapT<350){
            const now=performance.now();
            if(now-lastTapEnd<300){ recenterView(); lastTapEnd=0; }
            else { lastTapEnd=now; toggleBloom(); updateHintBar(); }
        }
        dragging=false;});
    window.addEventListener("wheel",function(e){targetZoom=Math.max(1.8,Math.min(18,targetZoom-e.deltaY*0.005));e.preventDefault();},{passive:false});
    window.addEventListener('keydown',function(e){
        if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
            const i=ORDER.indexOf(currentFlower);
            setFlower(ORDER[(i+(e.key==='ArrowRight'?1:ORDER.length-1))%ORDER.length]);
        } else if(e.key===' '){ e.preventDefault(); toggleTour(); }
        else if(e.key==='h'||e.key==='H'){ toggleHide(); }
        else if(e.key==='w'||e.key==='W'){ cycleWeather(); }
        else if(e.key==='b'||e.key==='B'){ toggleBloom(); updateHintBar(); }
        else if(e.key==='r'||e.key==='R'){ recenterView(); }
        else if(e.key==='d'||e.key==='D'){ triggerDream(); }
    });

    // ---------------- Switcher + toolbar ----------------
    const switcher=document.getElementById('switcher');
    const infoCardEl=document.getElementById('infoCard'),
          fnameEl=document.getElementById('fname'),
          fdescEl=document.getElementById('fdesc'),
          fhintEl=document.getElementById('fhint');
    const btnMap={};
    let firstBloom=true, swapTimer=0;

    const SVG_ICONS={
        play:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><polygon points="8,5 19,12 8,19" fill="currentColor" stroke="none"/></svg>',
        pause:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="7" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none"/></svg>',
        midnight:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
        aurora:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 16c3-6 6-6 9-1s6 5 9-3"/><path d="M4 11c3-5 6-5 9-1s5 4 7-2" opacity="0.65"/></svg>',
        snow:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5L4.2 16.5"/><circle cx="12" cy="12" r="2.2"/></svg>',
        rain:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M6.5 14h11a3.5 3.5 0 0 0 .5-6.95A5.5 5.5 0 0 0 7.2 6.2 3.8 3.8 0 0 0 6.5 14z"/><path d="M9 17.5l-1 3M13 17.5l-1 3M17 17.5l-1 3"/></svg>',
        eye:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
        eyeOff:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 3l18 18"/><path d="M10.6 5.7A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16.5 16.5 0 0 1-3.2 4"/><path d="M6.5 7.4A16.5 16.5 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9.4 9.4 0 0 0 3.4-.6"/></svg>'
    };

    const _svgParser = new DOMParser();
    function setSvgIcon(el, svgStr){
        if(!el || !svgStr) return;
        const doc = _svgParser.parseFromString(svgStr, 'image/svg+xml');
        const svg = doc.documentElement;
        if(svg && svg.nodeName.toLowerCase() === 'svg'){
            el.textContent = '';
            el.appendChild(document.importNode(svg, true));
        }
    }
    function hexToRgbStr(hex){
        const c=new THREE.Color(hex);
        return Math.round(c.r*255)+', '+Math.round(c.g*255)+', '+Math.round(c.b*255);
    }
    function applyThemeAccent(glowHex, auraHex){
        const r=document.documentElement.style;
        r.setProperty('--accent', hexToRgbStr(glowHex));
        r.setProperty('--accent-deep', hexToRgbStr(auraHex || glowHex));
    }
    function updateHintBar(){
        const W=WEATHERS[weatherNow] || WEATHERS.midnight;
        const state=bloomDir>0 ? 'blooming' : 'furled';
        fhintEl.textContent='';
        const addSpan=function(txt, cls){
            const sp=document.createElement('span');
            if(cls) sp.className=cls;
            sp.textContent=txt;
            fhintEl.appendChild(sp);
        };
        addSpan(state, 'status-pill');
        addSpan('·');
        addSpan(W.name, 'status-pill');
        addSpan('·');
        addSpan('drag · scroll · tap to bloom · W weather');
    }
    function updateWeatherUI(key, W){
        if(!weatherBtn) return;
        setSvgIcon(weatherBtn, SVG_ICONS[key] || SVG_ICONS.midnight);
        weatherBtn.setAttribute('data-tip', 'Weather: '+W.name+' (W)');
        weatherBtn.setAttribute('aria-label', 'Weather: '+W.name);
        updateHintBar();
    }

    function setFlower(key){
        if(currentFlower===key && petalItems.length+coreItems.length>0) return;
        clearFlower();
        bloomDir=1;
        currentFlower=key;
        const F=FLOWERS[key];
        F.build();
        centerGlow.color.set(F.glow);
        bottomGlow.color.set(F.glow);
        auraMat.color.set(F.aura);
        haloMat.color.set(F.glow);
        // heart glint: gold star, ring pulled toward violet unless the bloom claims its own tint
        glintMat.color.set(F.glow).lerp(new THREE.Color(0xffd0a0), 0.65);
        if(F.ringTint!==undefined){
            ringMat.color.set(F.ringTint);
        } else {
            ringMat.color.set(F.aura).lerp(new THREE.Color(0xb060ff), 0.5);
        }
        tintMoths(F.glow);
        trailMat.color.set(F.glow);
        applyThemeAccent(F.glow, F.aura);

        // graceful specimen card crossfade
        clearTimeout(swapTimer);
        if(!firstBloom) infoCardEl.classList.add('swap');
        fnameEl.textContent=F.label;
        const lat=document.createElement('span');
        lat.className='latin'; lat.textContent=F.latin;
        fnameEl.appendChild(lat);
        fdescEl.textContent=F.desc;
        updateHintBar();
        if(!firstBloom){
            swapTimer=setTimeout(function(){ infoCardEl.classList.remove('swap'); }, 90);
        }

        ORDER.forEach(function(k){
            btnMap[k].classList.toggle('active',k===key);
            if(k===key && btnMap[k].scrollIntoView) btnMap[k].scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
        });
        tourAcc=0;
        if(!firstBloom) spawnBurst(0.7);
        firstBloom=false;
    }

    function setFlowerBtnLabel(btn, label, glowHex){
        btn.style.setProperty('--dot', '#'+new THREE.Color(glowHex).getHexString());
        btn.textContent='';
        const dot=document.createElement('span'); dot.className='fdot';
        const txt=document.createElement('span'); txt.textContent=label;
        btn.appendChild(dot); btn.appendChild(txt);
    }
    function triggerDream(){
        regenDream();
        if(currentFlower==='dream'){ clearFlower(); currentFlower=''; }
        setFlower('dream');
        if(btnMap.dream) setFlowerBtnLabel(btnMap.dream, FLOWERS.dream.label, FLOWERS.dream.glow);
        toast('✨ '+dreamState.name);
    }

    ORDER.forEach(function(key, idx){
        if(idx===5){
            const sep=document.createElement('span');
            sep.className='switcher-sep'; sep.setAttribute('aria-hidden','true');
            switcher.appendChild(sep);
        }
        const b=document.createElement('button');
        b.className='flower-btn';
        setFlowerBtnLabel(b, FLOWERS[key].label, FLOWERS[key].glow);
        if(key==='dream'){
            b.addEventListener('click', triggerDream);
        } else {
            b.addEventListener('click',function(){ if(currentFlower!==key) setFlower(key); });
        }
        switcher.appendChild(b); btnMap[key]=b;
    });

    // toolbar
    let tourOn=false, tourAcc=0;
    const tourBtn=document.getElementById('tourBtn'),
          diceBtn=document.getElementById('diceBtn'),
          dreamBtn=document.getElementById('dreamBtn'),
          weatherBtn=document.getElementById('weatherBtn'),
          photoBtn=document.getElementById('photoBtn'),
          soundBtn=document.getElementById('soundBtn'),
          hideBtn=document.getElementById('hideBtn');
    const toastEl=document.getElementById('toast');
    let toastTimer=null;
    function toast(msg){
        toastEl.textContent=msg; toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer=setTimeout(function(){ toastEl.classList.remove('show'); },1850);
    }
    function toggleTour(){
        tourOn=!tourOn; tourAcc=0;
        tourBtn.classList.toggle('on',tourOn);
        setSvgIcon(tourBtn, tourOn ? SVG_ICONS.pause : SVG_ICONS.play);
        tourBtn.setAttribute('data-tip', tourOn?'Pause tour (Space)':'Garden tour (Space)');
        toast(tourOn ? '✦ garden tour started' : '✦ tour paused');
    }
    function toggleHide(){
        const hidden=document.body.classList.toggle('ui-hidden');
        hideBtn.classList.toggle('on',hidden);
        setSvgIcon(hideBtn, hidden ? SVG_ICONS.eyeOff : SVG_ICONS.eye);
        hideBtn.setAttribute('data-tip', hidden?'Show interface (H)':'Hide interface (H)');
    }
    tourBtn.addEventListener('click',toggleTour);
    diceBtn.addEventListener('click',function(){
        let k; do{ k=ORDER[Math.floor(Math.random()*ORDER.length)]; }while(k===currentFlower);
        setFlower(k);
    });
    dreamBtn.addEventListener('click', triggerDream);
    weatherBtn.addEventListener('click',cycleWeather);
    photoBtn.addEventListener('click',function(){
        renderFrame();   // fresh frame so toDataURL captures it
        try{
            const a=document.createElement('a');
            a.download=(FLOWERS[currentFlower].label||'flower')
                .replace(/[^\w]+/g,'-').replace(/^-+|-+$/g,'')+'-night-garden.png';
            a.href=canvas.toDataURL('image/png');
            document.body.appendChild(a); a.click(); a.remove();
            toast('✧ photograph saved');
        }catch(err){ toast('✧ could not save here'); }
    });
    soundBtn.addEventListener('click',function(){
        setAudio(!audioOn);
        soundBtn.classList.toggle('on',audioOn);
        soundBtn.setAttribute('data-tip', audioOn?'Silence soundtrack':'Night soundtrack');
    });
    hideBtn.addEventListener('click',toggleHide);

    // ---------------- Animate ----------------
    // Frame pacing. Phones still need the cap: left alone, requestAnimationFrame
    // runs as fast as the display — 120Hz on a ProMotion iPhone, which doubles
    // the GPU work of an already fill-rate-heavy scene and gets the phone hot
    // within minutes. So there it stays capped, and drops again once nobody has
    // touched anything, because the garden is only drifting by then.
    //
    // On a desktop that same cap was the single worst thing about how this felt.
    // A fixed millisecond budget does not divide evenly into a 144Hz refresh, so
    // the renderer landed on every third vsync — 48fps, not the 60 it thought it
    // was pacing — and after five idle seconds it halved to a visible 29fps
    // stutter while you were sitting there watching it. Uncapped, every frame is
    // vsync-aligned and evenly spaced, which is what smooth actually means. The
    // scene has the headroom: it renders in about 7ms.
    const FPS_ACTIVE=MOBILE?60:0, FPS_IDLE=MOBILE?30:0, IDLE_AFTER_MS=5000;
    let lastNow=performance.now(), lastInput=lastNow, paused=false;

    function noteInput(){ lastInput=performance.now(); }
    ['pointerdown','pointermove','wheel','keydown','touchstart','touchmove']
        .forEach(function(e){ window.addEventListener(e,noteInput,{passive:true}); });

    // Stop rendering outright when the app is backgrounded or the screen locks.
    document.addEventListener('visibilitychange',function(){
        if(document.hidden){ paused=true; slowStreak=0; }
        else if(paused && !stuckOpen && !resting){
            paused=false; lastNow=performance.now(); lastBeat=lastNow; slowStreak=0; noteInput(); animate();
        }
    });

    function animate(){
        if(paused) return;                 // resumed by visibilitychange
        requestAnimationFrame(animate);
        const nowMs=performance.now();
        isIdle=(nowMs-lastInput>IDLE_AFTER_MS);
        const cap=isIdle?FPS_IDLE:FPS_ACTIVE;
        if(cap && nowMs-lastNow<1000/cap-1) return;   // too early — skip, keeps lastNow honest
        const rawDt=(nowMs-lastNow)/1000;
        let dtReal=rawDt; lastNow=nowMs;
        if(dtReal>0.1) dtReal=0.1;
        // Everything below was written assuming a 60fps frame. fs restates each
        // fixed per-frame step in those units so the garden moves at the same
        // speed whatever rate we settle on.
        const fs=Math.max(0.2,Math.min(3,dtReal*60));
        time+=0.012*fs;

        const F=FLOWERS[currentFlower], m=F.motion||{};

        bloomT=Math.max(0,Math.min(1, bloomT + bloomDir*(bloomDir>0?0.022:0.030)*fs));
        // ease out when opening, ease in when closing — feels like it relaxes shut
        const bloomEase = bloomDir>0 ? 1-Math.pow(1-bloomT,3) : bloomT*bloomT*(3-2*bloomT);

        const breath=0.5+0.5*Math.sin(time*0.18);
        const dynamicOpen=(F.open+breath*0.08)*(0.4+0.6*bloomEase);
        const dynamicBloom=(0.4+breath*0.14)*bloomEase;

        for(let k=0;k<petalItems.length;k++){
            const p=petalItems[k];
            let flutter=(Math.sin(time*1.6+p.windOffset)*0.012*p.flutter
                      + Math.sin(time*3.1+p.windOffset*1.7)*0.005*p.flutter)*(1+windKick*2.6);
            if(m.ripple){
                const phase = m.byRing ? -p.ringPhase*1.3 : p.windOffset*(m.windF||1);
                flutter += m.ripple*Math.sin(time*(m.rippleS||0.8)+phase);
            }
            const elevX=p.baseElevation*(1-dynamicOpen)+flutter;
            const wy=Math.sin(time*0.55+p.windOffset*1.2)*0.009;
            const azX=wy*0.4;
            const azZ=wy*0.6+Math.sin(time*0.9+p.windOffset)*0.005;
            const azY=p.twist ? p.bloomOffset+dynamicBloom*p.twistAmt*Math.sin(p.bloomOffset)
                              : p.bloomOffset;
            if(p.inst){
                // azimuth * elevation * (baked scale and twist) — the same product
                // the three nested Groups used to build, done in one place.
                _eul.set(azX,azY,azZ);
                _mA.makeRotationFromEuler(_eul);
                _mB.makeRotationX(elevX);
                _mA.multiply(_mB).multiply(p.local);
                p.inst.setMatrixAt(p.index,_mA);
            } else {                       // orchid: hand-placed petals, still Groups
                p.group.rotation.x=elevX;
                p.azimuthGroup.rotation.x=azX;
                p.azimuthGroup.rotation.z=azZ;
                if(p.twist) p.azimuthGroup.rotation.y=azY;
            }
        }
        for(let k=0;k<petalRings.length;k++) petalRings[k].instanceMatrix.needsUpdate=true;

        const shim=m.shimmer||1;
        for(let k=0;k<coreItems.length;k++){
            const c=coreItems[k];
            if(c.type==='pend'){
                c.group.rotation.z=Math.sin(time*1.05+c.phase)*c.amp;
                c.group.rotation.x=Math.cos(time*0.85+c.phase*1.3)*c.amp*0.55;
            } else if(c.type==='spin'){
                c.mesh.rotation.y=time*c.speed+c.phase;
                c.mesh.position.y=c.baseY+Math.sin(time*0.95+c.phase)*(c.sway||0.03);
            } else if(c.type==='pulseRing'){
                const w=0.5+0.5*Math.sin(time*0.85+c.phase);
                c.mesh.scale.setScalar(0.96+w*0.09);
                c.mesh.material.opacity=0.08+w*0.18;
            } else if(c.type==='fall'){
                c.y-=c.spd*dtReal;
                if(c.y<-2.2) c.y=2.2;
                c.mesh.position.set(c.x0+Math.sin(time*0.9+c.phase)*c.amp, c.y, c.z0+Math.cos(time*0.8+c.phase)*c.amp);
                c.mesh.rotation.set(time*0.9+c.phase, time*1.2, Math.sin(time+c.phase)*0.8);
            } else {
                c.mesh.position.y=c.baseY+Math.sin(time*2.2*shim+c.phase)*(c.sway||0.02);
                if(c.baseRotZ!==undefined) c.mesh.rotation.z=c.baseRotZ+Math.sin(time*1.7+c.phase)*0.06*shim;
            }
        }
        for(let k=0;k<instItems.length;k++){
            const c=instItems[k];
            if(c.rise){
                const span=1.45, cyc=((c.baseY + time*(c.spd||0.38)) % span);
                const drift=Math.sin(time*1.4+c.phase)*c.sway;
                _mA.makeTranslation(c.x+drift, 0.32+cyc, c.z+Math.cos(time*1.2+c.phase)*c.sway);
            } else {
                _mA.makeTranslation(c.x, c.baseY+Math.sin(time*2.2*shim+c.phase)*c.sway, c.z);
            }
            c.inst.setMatrixAt(c.index,_mA);
            c.inst.instanceMatrix.needsUpdate=true;
        }

        if(coreGroup){
            if(currentFlower!=='dicentra') coreGroup.rotation.y=time*0.05;
            coreGroup.scale.setScalar(0.2+0.8*bloomEase);
            if(m.podPulse) coreGroup.scale.multiplyScalar(1+0.03*Math.sin(time*1.1));
        }

        const tiltX=(m.nx||0)*Math.sin(time*(m.nxs||0.5));
        const tiltZ=(m.nz||0)*Math.cos(time*(m.nzs||0.42));
        const bob=(m.bob||0)*Math.sin(time*(m.bobs||0.6));
        const pulse=1+(m.pulse||0)*Math.sin(time*(m.pulses||0.6));

        if(!dragging){
            idle+=fs;
            if(idle>200) targetRotY+=0.0011*fs;
            targetRotY+=velY*fs;
            targetRotX=Math.max(-0.62,Math.min(1.22,targetRotX+velX*fs));
            const damp=Math.exp(-dtReal*5.5);
            velY*=damp; velX*=damp;
        }
        const rotLerp=1-Math.exp(-dtReal*11);
        rotY+=(targetRotY-rotY)*rotLerp;
        rotX+=(targetRotX-rotX)*rotLerp;
        const pX=MOBILE?0:hoverX*0.045, pY=MOBILE?0:hoverY*0.03;
        flowerGroup.rotation.y=rotY+pX;
        flowerGroup.rotation.x=rotX+tiltX+pY;
        flowerGroup.rotation.z=tiltZ;
        flowerGroup.position.y=bob;
        flowerGroup.scale.setScalar((1+0.012*Math.sin(time*1.1))*(0.55+0.45*bloomEase)*pulse);

        const gb=F.glowBoost||1;
        centerGlow.intensity=(2.4+1.0*Math.sin(time*1.25))*gb+burstFlash*3;
        burstFlash*=Math.pow(0.94,fs);
        rimLight.intensity=0.8+0.3*Math.sin(time*1.4);
        backRim.intensity=0.55+0.25*Math.sin(time*1.7);
        movingLight.position.set(1.4*Math.sin(time*0.7),1.5,1.1*Math.cos(time*0.55));
        movingLight.intensity=0.95+0.5*Math.sin(time*1.9);
        movingLight2.position.set(-1.4*Math.cos(time*0.5),1.0,1.2*Math.sin(time*0.62));
        movingLight2.intensity=0.65+0.35*Math.sin(time*1.5);
        bottomGlow.intensity=0.5+0.3*Math.sin(time*1.2);

        const pp=fpGeo.attributes.position.array;
        const wk=windKick*0.05*fs;
        for(let i=0;i<fpCount;i++){
            const idx=i*3;
            const ang=(fpAng[i]+=0.0009*fpVel[i]*fs);
            const rad=fpRad[i];
            pp[idx]=Math.cos(ang)*rad+wk;
            pp[idx+2]=Math.sin(ang)*rad;
            let py=pp[idx+1]-(0.0016*fpVel[i]+0.0006)*fs+Math.sin(time*1.3+i)*0.0009*fs;
            if(py<-1.8) py=3.4;
            pp[idx+1]=py;
        }
        fpGeo.attributes.position.needsUpdate=true;

        glitter.rotation.y+=0.0018*fs; glitter.rotation.x=Math.sin(time*0.3)*0.09;
        glitter.material.opacity=0.75+0.25*Math.sin(time*2.0);
        pollen.rotation.y-=0.001*fs; pollen.rotation.x=Math.cos(time*0.28)*0.07;
        dust.rotation.y+=0.0012*fs; dust.rotation.x=Math.sin(time*0.4)*0.06;
        stars.rotation.y+=0.0004*fs; starMat.size=0.28+Math.sin(time*1.5)*0.045;

        // fireflies wander and blink
        for(let i=0;i<fireflies.length;i++){
            const f=fireflies[i];
            f.s.position.set(
                f.cx+Math.sin(time*f.fx+f.p1)*f.ax,
                f.cy+Math.sin(time*f.fy+f.p2)*f.ay,
                f.cz+Math.cos(time*f.fz+f.p3)*f.az);
            const bl=Math.max(0,Math.sin(time*f.bf+f.bp));
            f.m.opacity=(0.06+Math.pow(bl,3)*0.85)*fireflyMul;
            f.s.scale.setScalar(f.sc*(0.7+0.5*bl));
        }

        // mist drifts
        for(let i=0;i<mists.length;i++){
            const mm=mists[i];
            mm.m.position.x=Math.sin(time*mm.sp+mm.ph)*3.2;
            mm.m.material.opacity=0.14+0.06*Math.sin(time*0.35+mm.ph);
        }

        // grass sways (throttle alternating frames on idle mobile to save CPU)
        if(!MOBILE || !isIdle || (frameIdx&1)===0){
            for(let i=0;i<blades.length;i++){
                const bb=blades[i];
                _bladeD.position.set(bb.x,-4.0,bb.z);
                _bladeD.rotation.set(0,bb.rotY,
                    bb.base+Math.sin(time*0.9+bb.ph)*bb.amp*(1+windKick*2.5)-windKick*0.15);
                _bladeD.scale.set(bb.w,bb.h,1);
                _bladeD.updateMatrix();
                grassInst.setMatrixAt(bb.i,_bladeD.matrix);
            }
            grassInst.instanceMatrix.needsUpdate=true;
        }

        // shooting stars
        for(let i=0;i<shooters.length;i++){
            const sh=shooters[i];
            if(sh.t>=1){
                sh.wait-=dtReal;
                if(sh.wait<=0){ if(weatherNow!=='rain') launchShooter(sh); sh.wait=6+Math.random()*10; }
            } else {
                sh.t+=dtReal/sh.dur;
                const tt=Math.min(1,sh.t);
                sh.s.position.set(sh.x0+sh.dx*tt, sh.y0+sh.dy*tt, sh.z);
                sh.m.opacity=Math.sin(Math.PI*tt)*0.9;
            }
        }

        updateBursts(dtReal);
        updateTrail(dtReal);

        tSec+=dtReal;
        updateMoths(tSec);
        updateWeather(dtReal,tSec);
        windKick*=Math.exp(-dtReal*1.7);

        // heart glint rides the flower's core
        flowerGroup.updateMatrixWorld(true);
        glintAnchor.set(0, 0.5, 0).applyMatrix4(flowerGroup.matrixWorld);
        glintGroup.position.copy(glintAnchor);
        const gp = 0.5 + 0.5*Math.sin(time*1.5);
        const gs = flowerGroup.scale.x;
        // soften the heart glint smoothly when zoomed very close so delicate stamens stay crisp
        const closeFade = Math.max(0.28, Math.min(1, (currentZoom - 2.4) / 3.4));
        glintSprite.scale.setScalar((2.5 + 0.55*gp + burstFlash*1.6) * gs);
        glintMat.opacity = (0.34 + 0.24*gp) * bloomEase * closeFade;
        glintMat.rotation = time*0.07;
        ringSprite.scale.setScalar((2.05 + 0.14*Math.sin(time*0.85)) * gs);
        ringMat.opacity = (0.30 + 0.13*Math.sin(time*1.05)) * bloomEase * closeFade;
        ringMat.rotation = -time*0.04;

        // flower halo breathes with its bloom
        haloMat.opacity=(0.17+0.06*Math.sin(time*1.1))*(F.glowBoost||1)*(0.4+0.6*bloomEase)+burstFlash*0.16;
        halo.scale.setScalar(7.2+0.6*Math.sin(time*0.9)+burstFlash*1.2);

        // garden tour
        if(tourOn){
            tourAcc+=dtReal;
            if(tourAcc>10 && bloomDir>0 && bloomT>=1){
                tourAcc=0;
                setFlower(ORDER[(ORDER.indexOf(currentFlower)+1)%ORDER.length]);
            }
        }

        currentZoom+=(targetZoom-currentZoom)*(1-Math.pow(0.9,fs));
        camera.position.z=currentZoom; camera.position.y=1.5+currentZoom*0.02;
        camera.lookAt(0,0.85,0);
        // keepsake reveal: only legible once the viewer has zoomed in very close
        if(keepsakeMesh){
            const mk=keepsakeMesh;
            // fully hidden until zoom passes ~3.4, full at ~2.0
            let rev=(3.4-currentZoom)/1.4; rev=Math.max(0,Math.min(1,rev));
            const tw=0.72+Math.sin(time*1.7)*0.05;
            mk.material.opacity=rev*rev*tw;
            mk.visible=rev>0.001;
        }
        renderFrame();
        lastBeat = performance.now();
        frameIdx++;
        // Track sustained low-FPS stalls (ignore first 4s boot & backgrounded tabs)
        if (!stuckOpen && !resting && !document.hidden && (lastBeat - bootMs) > 4000) {
            if (rawDt > 2.4) {
                openStuckPrompt('Your device paused for a moment. Are you stuck? You can close the garden or switch to smooth mode.');
            } else if (rawDt > 0.13) {
                slowStreak += rawDt;
                if (slowStreak > 4.2) {
                    slowStreak = 0;
                    openStuckPrompt('Your device is running a little slow. Are you stuck? You can close the garden or switch to smooth mode.');
                }
            } else {
                slowStreak = Math.max(0, slowStreak - rawDt * 1.5);
            }
        }
    }

    // ---------------- Freeze / stall watchdog & close recovery ----------------
    const stuckScrim = document.getElementById('stuckScrim');
    const stuckMsg = document.getElementById('stuckMsg');
    const stuckCloseBtn = document.getElementById('stuckCloseBtn');
    const stuckSmoothBtn = document.getElementById('stuckSmoothBtn');
    const stuckReloadBtn = document.getElementById('stuckReloadBtn');
    const restingVeil = document.getElementById('restingVeil');
    const reopenBtn = document.getElementById('reopenBtn');
    const bootMs = performance.now();
    let lastBeat = bootMs, slowStreak = 0, stuckOpen = false, resting = false, smoothMode = false, frameIdx = 0, isIdle = false;

    function openStuckPrompt(message) {
        if (stuckOpen || resting) return;
        stuckOpen = true;
        paused = true;
        if (message) stuckMsg.textContent = message;
        stuckScrim.classList.add('show');
    }
    function closeGardenGracefully() {
        stuckOpen = false;
        resting = true;
        paused = true;
        stuckScrim.classList.remove('show');
        if (audioOn) { setAudio(false); soundOff(); }
        clearFlower();
        try { renderer.setRenderTarget(null); renderer.clear(); } catch (e) {}
        restingVeil.classList.add('show');
        // Try closing the window/PWA directly; if browser blocks it, restingVeil stays with 0% GPU
        try { window.close(); } catch (e) {}
    }
    function enableSmoothMode() {
        smoothMode = true;
        renderer.shadowMap.enabled = false;
        mainLight.castShadow = false;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 0.78));
        renderer.setSize(w, h);
        renderFrame.resize();
        stuckOpen = false;
        slowStreak = 0;
        stuckScrim.classList.remove('show');
        paused = false;
        lastNow = performance.now();
        lastBeat = lastNow;
        noteInput();
        toast('✦ smooth mode enabled');
        animate();
    }
    stuckCloseBtn.addEventListener('click', closeGardenGracefully);
    stuckSmoothBtn.addEventListener('click', enableSmoothMode);
    stuckReloadBtn.addEventListener('click', function(){ location.reload(); });
    reopenBtn.addEventListener('click', function(){ location.reload(); });

    // Heartbeat catches complete rAF freezes while page is visible
    setInterval(function(){
        if (paused || stuckOpen || resting || document.hidden) return;
        const now = performance.now();
        if (now - bootMs > 4500 && now - lastBeat > 3200) {
            openStuckPrompt('Your device got stuck rendering the scene. Would you like to close the garden, or continue in smooth mode?');
        }
    }, 1500);

    // WebGL context loss safety net
    canvas.addEventListener('webglcontextlost', function(e){
        e.preventDefault();
        openStuckPrompt('The display graphics reset on your device. Would you like to close or reload the garden?');
    }, false);
    canvas.addEventListener('webglcontextrestored', function(){
        if (!resting) location.reload();
    }, false);

    window.addEventListener('resize',function(){
        w=window.innerWidth; h=window.innerHeight;
        camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h);
        renderFrame.resize();
    });

    canvas.style.cursor='grab';
    setFlower('peony'); bloomT=1;
    setWeather('aurora',true);
    animate();
})();

/* ---------------- Install & offline ----------------
   Registers the service worker, then drives "add to home screen".
   Chromium fires beforeinstallprompt and we can raise the real OS dialog;
   Safari never fires it, so iOS gets a walkthrough of the Share sheet. */
(function () {
    'use strict';

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw.js').catch(function () {});
        });
    }

    const btn = document.getElementById('installBtn');
    const scrim = document.getElementById('installScrim');
    const steps = document.getElementById('installSteps');
    const closeBtn = document.getElementById('installClose');

    const ua = navigator.userAgent;
    // iPadOS 13+ reports itself as a Mac, so fall back to the touch-point count
    const isIOS = /iPad|iPhone|iPod/.test(ua) ||
                  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isMobile = isIOS || /Android|Mobile/i.test(ua);
    const installed = window.matchMedia('(display-mode: standalone)').matches ||
                      window.navigator.standalone === true;

    const IOS_STEPS = [
        ['Tap the ', 'Share', ' button in the Safari toolbar'],
        ['Scroll down and choose ', 'Add to Home Screen', ''],
        ['Tap ', 'Add', ' — the garden lands beside your apps']
    ];
    const MENU_STEPS = [
        ['Open your browser’s ', 'menu', ''],
        ['Choose ', 'Install app', ' or Add to Home screen'],
        ['Confirm — it opens full-screen from then on', '', '']
    ];

    let deferred = null;

    function render(list) {
        steps.textContent = '';
        list.forEach(function (parts, i) {
            const li = document.createElement('li');
            const n = document.createElement('span');
            n.className = 'step';
            n.textContent = String(i + 1);
            const body = document.createElement('span');
            if (parts[0]) body.appendChild(document.createTextNode(parts[0]));
            if (parts[1]) {
                const b = document.createElement('b');
                b.textContent = parts[1];
                body.appendChild(b);
            }
            if (parts[2]) body.appendChild(document.createTextNode(parts[2]));
            li.appendChild(n);
            li.appendChild(body);
            steps.appendChild(li);
        });
    }

    function openSheet() {
        render(isIOS ? IOS_STEPS : MENU_STEPS);
        scrim.classList.add('show');
        closeBtn.focus();
    }
    function closeSheet() { scrim.classList.remove('show'); }

    if (!installed && isMobile) btn.hidden = false;

    window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();          // keep Chrome's own mini-infobar out of the sky
        deferred = e;
        if (!installed) btn.hidden = false;
    });

    window.addEventListener('appinstalled', function () {
        deferred = null;
        btn.hidden = true;
        closeSheet();
    });

    btn.addEventListener('click', function () {
        if (!deferred) { openSheet(); return; }
        const e = deferred;
        deferred = null;             // single-use, whichever way this goes
        // prompt() can fail synchronously or reject a promise depending on why
        // it was refused; either way fall back to showing the instructions
        let pending;
        try {
            pending = e.prompt();
        } catch (err) {
            openSheet();
            return;
        }
        Promise.resolve(pending).catch(function () { openSheet(); });
        Promise.resolve(e.userChoice).then(function (choice) {
            if (choice && choice.outcome === 'accepted') btn.hidden = true;
        }).catch(function () {});
    });

    closeBtn.addEventListener('click', closeSheet);
    scrim.addEventListener('click', function (e) { if (e.target === scrim) closeSheet(); });
    window.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && scrim.classList.contains('show')) {
            e.stopPropagation();
            closeSheet();
        }
    }, true);
})();
