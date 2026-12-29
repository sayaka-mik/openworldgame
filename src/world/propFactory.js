import * as THREE from 'three';
import { getPalette } from '../config/palettes.js';

function flatMat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness: 0.88,
    metalness: 0.04,
    ...extra,
  });
}

/**
 * Handcrafted Primitive Prop, Landmark & Bridge Factory.
 * Strictly zero external models/textures and zero Math.random().
 */
export class PropFactory {
  buildVistaProxyForLandmark(lm, terrain, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    const y = terrain.sampleAnalytic(lm.x, lm.z).height;
    const s = lm.scale || 1;
    const g = new THREE.Group();
    g.position.set(lm.x, y, lm.z);

    if (lm.type === 'sky_light_pillar') {
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4 * s, 2.3 * s, 130, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: palette.pillarGlow,
          transparent: true,
          opacity: 0.3,
          side: THREE.DoubleSide,
          fog: false,
          depthWrite: false,
        })
      );
      beam.position.y = 65;
      g.add(beam);
      return g;
    }

    if (lm.type === 'windmill') {
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5 * s, 2.8 * s, 16 * s, 7),
        flatMat(palette.stoneLight)
      );
      tower.position.y = 8 * s;
      g.add(tower);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(2.3 * s, 3.6 * s, 7),
        flatMat(0x7c5547)
      );
      roof.position.y = 17.5 * s;
      g.add(roof);
      return g;
    }

    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(3.2 * s, 18 * s, 6),
      flatMat(palette.stoneMid)
    );
    spire.position.y = 9 * s;
    g.add(spire);
    return g;
  }

  buildBridge(bridge, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    const g = new THREE.Group();
    g.position.set(bridge.x, 0, bridge.z);
    g.rotation.y = bridge.yaw || 0;

    const woodMid = flatMat(palette.woodMid);
    const woodDark = flatMat(palette.woodDark);
    const stoneMat = flatMat(palette.stoneMid);

    const len = bridge.length;
    const w = bridge.width;
    const deckBase = (bridge.deckY ?? 2.3) - 1.15;
    const segments = 12;
    const segLen = len / segments;

    for (let i = 0; i < segments; i++) {
      const zMid = -len * 0.5 + (i + 0.5) * segLen;
      const u = Math.min(1, Math.abs(zMid) / (len * 0.5));
      const yDeck = deckBase + Math.cos(u * Math.PI * 0.5) * 1.45;
      const zNext = zMid + segLen * 0.5;
      const zPrev = zMid - segLen * 0.5;
      const yNext = deckBase + Math.cos(Math.min(1, Math.abs(zNext) / (len * 0.5)) * Math.PI * 0.5) * 1.45;
      const yPrev = deckBase + Math.cos(Math.min(1, Math.abs(zPrev) / (len * 0.5)) * Math.PI * 0.5) * 1.45;
      const pitch = -Math.atan2(yNext - yPrev, segLen);

      const plank = new THREE.Mesh(new THREE.BoxGeometry(w, 0.36, segLen + 0.25), woodMid);
      plank.position.set(0, yDeck - 0.18, zMid);
      plank.rotation.x = pitch;
      plank.receiveShadow = true;
      plank.castShadow = true;
      g.add(plank);

      // Side railing posts every 2 segments
      if (i % 2 === 0 || i === segments - 1) {
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.35, 0.26), woodDark);
          post.position.set(side * (w * 0.5 - 0.22), yDeck + 0.62, zMid);
          post.castShadow = true;
          g.add(post);
        }
      }

      // Continuous handrail segments
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, segLen + 0.2), woodDark);
        rail.position.set(side * (w * 0.5 - 0.22), yDeck + 1.15, zMid);
        rail.rotation.x = pitch;
        g.add(rail);
      }
    }

    // Bridge support piers anchored into riverbed
    for (const pierZ of [-len * 0.32, 0, len * 0.32]) {
      for (const side of [-1, 1]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 5.2, 6), stoneMat);
        pier.position.set(side * (w * 0.42), deckBase - 1.8, pierZ);
        pier.castShadow = true;
        g.add(pier);
      }
    }

    // Side rail colliders (only along left/right edges so deck center is completely walkable)
    const yaw = bridge.yaw || 0;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const sideOffset = w * 0.5 + 0.15;
    const colliders = [-1, 1].map((side) => {
      const lx = side * sideOffset;
      return {
        type: 'box',
        x: bridge.x + lx * cos,
        z: bridge.z - lx * sin,
        halfW: 0.32,
        halfD: len * 0.48,
        yaw,
      };
    });

    return { mesh: g, colliders };
  }

  buildLandmark(lm, y, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    const s = lm.scale || 1;
    const yaw = lm.yaw || 0;

    if (lm.type === 'windmill') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      g.rotation.y = yaw;

      const stoneMat = flatMat(palette.stoneLight);
      const baseMat = flatMat(palette.stoneMid);
      const roofMat = flatMat(0x7c5446);
      const woodMat = flatMat(palette.woodDark);
      const sailMat = flatMat(0xdcd6c4);

      const foundation = new THREE.Mesh(new THREE.CylinderGeometry(3.5 * s, 4.1 * s, 2.2 * s, 8), baseMat);
      foundation.position.y = 0.9 * s;
      foundation.castShadow = true;
      foundation.receiveShadow = true;
      g.add(foundation);

      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.9 * s, 3.2 * s, 12.8 * s, 8), stoneMat);
      tower.position.y = 8.0 * s;
      tower.castShadow = true;
      tower.receiveShadow = true;
      g.add(tower);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.7 * s, 3.6 * s, 8), roofMat);
      cap.position.y = 16.0 * s;
      cap.castShadow = true;
      g.add(cap);

      // Rotating 4-blade Windmill Hub
      const rotorHub = new THREE.Group();
      rotorHub.position.set(0, 13.6 * s, 2.25 * s);
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.32 * s, 1.4 * s, 6), woodMat);
      axle.rotation.x = Math.PI / 2;
      rotorHub.add(axle);

      for (let i = 0; i < 4; i++) {
        const armGroup = new THREE.Group();
        armGroup.rotation.z = (i * Math.PI) / 2;

        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, 7.2 * s, 0.2 * s), woodMat);
        spar.position.y = 3.6 * s;
        spar.castShadow = true;
        armGroup.add(spar);

        const sail = new THREE.Mesh(new THREE.BoxGeometry(1.55 * s, 5.4 * s, 0.08 * s), sailMat);
        sail.position.set(0.85 * s, 4.3 * s, 0.06 * s);
        sail.castShadow = true;
        armGroup.add(sail);

        rotorHub.add(armGroup);
      }
      g.add(rotorHub);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: lm.x, z: lm.z, radius: 3.8 * s }],
        animate: (time) => {
          rotorHub.rotation.z = -time * 0.55;
        },
      };
    }

    if (lm.type === 'cottage') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      g.rotation.y = yaw;

      const wallMat = flatMat(0xc7c2b4);
      const trimMat = flatMat(palette.woodDark);
      const roofMat = flatMat(0x6c5147);

      const body = new THREE.Mesh(new THREE.BoxGeometry(5.2 * s, 3.4 * s, 4.2 * s), wallMat);
      body.position.y = 1.6 * s;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1 * s, 2.7 * s, 4), roofMat);
      roof.position.y = 4.6 * s;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.15, 1, 0.92);
      roof.castShadow = true;
      g.add(roof);

      const door = new THREE.Mesh(new THREE.BoxGeometry(1.05 * s, 1.9 * s, 0.16 * s), trimMat);
      door.position.set(0, 0.95 * s, 2.12 * s);
      g.add(door);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: lm.x, z: lm.z, halfW: 2.7 * s, halfD: 2.2 * s, yaw }],
      };
    }

    if (lm.type === 'sky_light_pillar') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);

      const stoneMat = flatMat(palette.pillarStone);
      const darkStoneMat = flatMat(palette.stoneDark);

      const base1 = new THREE.Mesh(new THREE.CylinderGeometry(5.2 * s, 6.0 * s, 1.0 * s, 8), darkStoneMat);
      base1.position.y = 0.35 * s;
      base1.receiveShadow = true;
      base1.castShadow = true;
      g.add(base1);

      const base2 = new THREE.Mesh(new THREE.CylinderGeometry(3.5 * s, 4.1 * s, 0.9 * s, 8), stoneMat);
      base2.position.y = 1.2 * s;
      base2.receiveShadow = true;
      base2.castShadow = true;
      g.add(base2);

      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.85 * s, 7.6 * s, 5), stoneMat);
        pylon.position.set(Math.cos(a) * 3.8 * s, 4.1 * s, Math.sin(a) * 3.8 * s);
        pylon.rotation.z = Math.cos(a) * 0.14;
        pylon.rotation.x = -Math.sin(a) * 0.14;
        pylon.castShadow = true;
        g.add(pylon);
      }

      const crystalMat = flatMat(palette.pillarGlow, {
        emissive: palette.pillarGlow,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15 * s, 0), crystalMat);
      crystal.scale.set(0.85, 1.85, 0.85);
      crystal.position.y = 5.4 * s;
      g.add(crystal);

      const outerBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15 * s, 2.0 * s, 125, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: palette.pillarGlow,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
          fog: false,
        })
      );
      outerBeam.position.y = 63;
      g.add(outerBeam);

      const innerBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36 * s, 0.65 * s, 125, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xe6fbff,
          transparent: true,
          opacity: 0.56,
          side: THREE.DoubleSide,
          depthWrite: false,
          fog: false,
        })
      );
      innerBeam.position.y = 63;
      g.add(innerBeam);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(2.3 * s, 0.12 * s, 6, 16),
        new THREE.MeshBasicMaterial({
          color: palette.pillarGlow,
          transparent: true,
          opacity: 0.65,
        })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 5.4 * s;
      g.add(halo);

      const beaconLight = new THREE.PointLight(palette.pillarGlow, 2.4, 38, 1.5);
      beaconLight.position.y = 6.2 * s;
      g.add(beaconLight);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: lm.x, z: lm.z, radius: 4.5 * s }],
        animate: (time) => {
          crystal.rotation.y = time * 0.85;
          crystal.position.y = 5.4 * s + Math.sin(time * 2.0) * 0.35;
          halo.rotation.z = -time * 0.6;
          halo.position.y = 5.4 * s + Math.sin(time * 2.0) * 0.35;
          outerBeam.material.opacity = 0.2 + Math.sin(time * 1.6) * 0.04;
        },
      };
    }

    if (lm.type === 'ruin_arch' || lm.type === 'west_gate') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      g.rotation.y = yaw;

      const isGrand = lm.type === 'west_gate';
      const span = (isGrand ? 4.8 : 3.9) * s;
      const height = (isGrand ? 8.2 : 6.2) * s;
      const colR = (isGrand ? 0.95 : 0.72) * s;

      const stoneMat = flatMat(palette.stoneLight);
      const darkMat = flatMat(palette.stoneMid);

      const leftCol = new THREE.Mesh(new THREE.BoxGeometry(colR * 2, height, colR * 2), stoneMat);
      leftCol.position.set(-span, height * 0.5 - 0.3, 0);
      leftCol.castShadow = true;
      leftCol.receiveShadow = true;
      g.add(leftCol);

      const rightCol = new THREE.Mesh(new THREE.BoxGeometry(colR * 2, height, colR * 2), stoneMat);
      rightCol.position.set(span, height * 0.5 - 0.3, 0);
      rightCol.castShadow = true;
      rightCol.receiveShadow = true;
      g.add(rightCol);

      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(span * 2 + colR * 2.8, 1.35 * s, colR * 2.2),
        darkMat
      );
      lintel.position.set(0, height + 0.25 * s, 0);
      lintel.castShadow = true;
      lintel.receiveShadow = true;
      g.add(lintel);

      if (isGrand) {
        const crest = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.75 * s, 0),
          flatMat(palette.pillarGlow, {
            emissive: palette.pillarGlow,
            emissiveIntensity: 0.35,
          })
        );
        crest.position.set(0, height + 1.55 * s, 0);
        g.add(crest);
      }

      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const colPositions = [
        { x: lm.x + -span * cos, z: lm.z - -span * sin, radius: colR * 1.15 },
        { x: lm.x + span * cos, z: lm.z - span * sin, radius: colR * 1.15 },
      ];

      return {
        mesh: g,
        colliders: colPositions.map((p) => ({ type: 'circle', x: p.x, z: p.z, radius: p.radius })),
      };
    }

    if (lm.type === 'camp_watchtower') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      g.rotation.y = yaw;

      const woodDark = flatMat(palette.woodDark);
      const woodMid = flatMat(palette.woodMid);
      const clothMat = flatMat(0xa65e46);

      const postOffsets = [
        [-1.3, -1.3],
        [1.3, -1.3],
        [-1.3, 1.3],
        [1.3, 1.3],
      ];
      for (const [px, pz] of postOffsets) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.24 * s, 7.6 * s, 6), woodDark);
        post.position.set(px * s, 3.6 * s, pz * s);
        post.castShadow = true;
        g.add(post);
      }

      const platform = new THREE.Mesh(new THREE.BoxGeometry(3.4 * s, 0.35 * s, 3.4 * s), woodMid);
      platform.position.y = 5.4 * s;
      platform.castShadow = true;
      platform.receiveShadow = true;
      g.add(platform);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8 * s, 2.0 * s, 4), clothMat);
      roof.position.y = 8.4 * s;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);

      const banner = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 2.4 * s, 0.85 * s), clothMat);
      banner.position.set(-1.7 * s, 4.1 * s, 0);
      g.add(banner);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: lm.x, z: lm.z, halfW: 1.55 * s, halfD: 1.55 * s, yaw }],
      };
    }

    if (lm.type === 'spring_monolith') {
      const g = new THREE.Group();
      g.position.set(lm.x, y, lm.z);
      const stoneMat = flatMat(palette.stoneLight);
      const mossMat = flatMat(palette.foliageMid);

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.1 * s, 2.6 * s, 1.6 * s, 7), stoneMat);
      plinth.position.y = 0.7 * s;
      g.add(plinth);

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * s, 1.15 * s, 4.4 * s, 6), stoneMat);
      spire.position.y = 3.2 * s;
      spire.rotation.z = 0.08;
      spire.castShadow = true;
      g.add(spire);

      const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 * s, 0), mossMat);
      cap.position.set(0.3 * s, 1.6 * s, 0.5 * s);
      g.add(cap);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: lm.x, z: lm.z, radius: 2.3 * s }],
      };
    }

    return {};
  }

  buildProp(prop, y, paletteKey = 'dawnMeadow') {
    const palette = getPalette(paletteKey);
    const s = prop.scale || 1;
    const yaw = prop.yaw || 0;

    if (prop.type === 'pillar') {
      const h = (prop.height || 4.2) * s;
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = yaw;

      const mat = flatMat(palette.stoneLight);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.5 * s, 0.55 * s, 1.5 * s), flatMat(palette.stoneMid));
      base.position.y = 0.2 * s;
      g.add(base);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48 * s, 0.56 * s, h, 7), mat);
      shaft.position.y = h * 0.5 + 0.2 * s;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      g.add(shaft);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: prop.x, z: prop.z, radius: 0.78 * s }],
      };
    }

    if (prop.type === 'palisade') {
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = yaw;

      const woodMat = flatMat(palette.woodMid);
      const darkWood = flatMat(palette.woodDark);
      for (let i = -2; i <= 2; i++) {
        const stakeH = (2.1 + (Math.abs(i) % 2) * 0.28) * s;
        const stake = new THREE.Mesh(new THREE.ConeGeometry(0.24 * s, stakeH, 5), woodMat);
        stake.position.set(i * 0.62 * s, stakeH * 0.5 - 0.15, 0);
        stake.castShadow = true;
        g.add(stake);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2 * s, 0.24 * s, 0.22 * s), darkWood);
      rail.position.y = 0.95 * s;
      g.add(rail);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: prop.x, z: prop.z, halfW: 1.6 * s, halfD: 0.35 * s, yaw }],
      };
    }

    if (prop.type === 'crate') {
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      g.rotation.y = yaw;

      const box1 = new THREE.Mesh(new THREE.BoxGeometry(1.15 * s, 1.0 * s, 1.15 * s), flatMat(palette.woodMid));
      box1.position.y = 0.45 * s;
      box1.castShadow = true;
      box1.receiveShadow = true;
      g.add(box1);

      const box2 = new THREE.Mesh(new THREE.BoxGeometry(0.8 * s, 0.72 * s, 0.8 * s), flatMat(palette.woodDark));
      box2.position.set(0.12 * s, 1.3 * s, -0.08 * s);
      box2.rotation.y = 0.42;
      box2.castShadow = true;
      g.add(box2);

      return {
        mesh: g,
        colliders: [{ type: 'box', x: prop.x, z: prop.z, halfW: 0.65 * s, halfD: 0.65 * s, yaw }],
      };
    }

    if (prop.type === 'brazier') {
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.9 * s, 0.55 * s, 1.0 * s, 7), flatMat(palette.stoneDark));
      bowl.position.y = 0.45 * s;
      bowl.castShadow = true;
      g.add(bowl);

      const flame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.55 * s, 0),
        flatMat(palette.bonfireEmber, {
          emissive: palette.bonfireEmber,
          emissiveIntensity: 1.1,
        })
      );
      flame.scale.set(0.8, 1.45, 0.8);
      flame.position.y = 1.35 * s;
      g.add(flame);

      const light = new THREE.PointLight(palette.bonfireEmber, 1.9, 20, 1.7);
      light.position.y = 1.9 * s;
      g.add(light);

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: prop.x, z: prop.z, radius: 0.9 * s }],
        animate: (time) => {
          flame.rotation.y = time * 2.4;
          const pulse = 1 + Math.sin(time * 7.5 + prop.x) * 0.14;
          flame.scale.set(0.8 * pulse, 1.45 * pulse, 0.8 * pulse);
          light.intensity = 1.75 + Math.sin(time * 8.2) * 0.25;
        },
      };
    }

    if (prop.type === 'signpost') {
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.3, 6), flatMat(palette.woodDark));
      post.position.y = 1.1;
      post.castShadow = true;
      g.add(post);

      const dirs = [
        { y: 1.95, rot: 0 },
        { y: 1.68, rot: -Math.PI / 2 },
        { y: 1.42, rot: Math.PI / 2 },
      ];
      for (const d of dirs) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.05), flatMat(palette.woodMid));
        board.position.set(0, d.y, 0);
        board.rotation.y = d.rot;
        board.translateZ(-0.42);
        board.castShadow = true;
        g.add(board);
      }

      return {
        mesh: g,
        colliders: [{ type: 'circle', x: prop.x, z: prop.z, radius: 0.28 }],
      };
    }

    if (prop.type === 'cairn') {
      const g = new THREE.Group();
      g.position.set(prop.x, y, prop.z);
      const m1 = flatMat(palette.stoneMid);
      const m2 = flatMat(palette.stoneLight);
      const s1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 * s, 0), m1);
      s1.scale.set(1.2, 0.65, 1.1);
      s1.position.y = 0.25 * s;
      g.add(s1);
      const s2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38 * s, 0), m2);
      s2.scale.set(1.1, 0.7, 1.0);
      s2.position.y = 0.72 * s;
      g.add(s2);
      const s3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 * s, 0), m1);
      s3.position.y = 1.08 * s;
      g.add(s3);
      return {
        mesh: g,
        colliders: [{ type: 'circle', x: prop.x, z: prop.z, radius: 0.55 * s }],
      };
    }

    return {};
  }
}
