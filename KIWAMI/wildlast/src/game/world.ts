/** Seeded, seamless continental world split into distinct biome regions. */
import { BiomeId, creatures, propGroups } from "./pack";

export const TS = 32;
export const REGION = 48;
export const WORLD_REGIONS = 5;
export const MW = REGION * WORLD_REGIONS;
export const MH = REGION * WORLD_REGIONS;

export type Placed = { group: string; id: string; x: number; y: number; kind: "prop" | "tree" | "tuft" };
export type World = {
  water: number[]; path: number[]; road: number[]; cliff: number[]; ground: number[];
  biomes: BiomeId[];
  bridges: Set<number>;
  props: Placed[];
  spawns: { id: string; x: number; y: number }[];
  start: { x: number; y: number };
};

const BIOME_GRID: BiomeId[] = [
  "frostpeak", "greenwood", "forgotten-kingdom", "hollow-marsh", "frostpeak",
  "sunken-sands", "greenwood", "hollow-marsh", "sunken-sands", "forgotten-kingdom",
  "frostpeak", "forgotten-kingdom", "greenwood", "hollow-marsh", "sunken-sands",
  "sunken-sands", "hollow-marsh", "forgotten-kingdom", "frostpeak", "greenwood",
  "forgotten-kingdom", "sunken-sands", "hollow-marsh", "greenwood", "frostpeak",
];

const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function generate(startingBiome: BiomeId = "greenwood", seed = 7): World {
  // Put the selected starting biome in the central region where the player spawns.
  // Keep every biome represented by swapping region assignments, not replacing one.
  const biomeGrid = [...BIOME_GRID];
  const selectedRegion = biomeGrid.indexOf(startingBiome);
  const centerRegion = Math.floor(WORLD_REGIONS / 2) * WORLD_REGIONS + Math.floor(WORLD_REGIONS / 2);
  if (selectedRegion >= 0 && selectedRegion !== centerRegion) {
    [biomeGrid[centerRegion], biomeGrid[selectedRegion]] = [biomeGrid[selectedRegion], biomeGrid[centerRegion]];
  }
  const rand = mulberry(seed);
  const noiseGrid = Array.from({ length: 4096 }, () => rand());
  const noise = (x: number, y: number, scale: number) => {
    const gx=x/scale, gy=y/scale, x0=Math.floor(gx), y0=Math.floor(gy), tx=gx-x0, ty=gy-y0;
    const v=(i:number,j:number)=>noiseGrid[((i*73+j*151)%noiseGrid.length+noiseGrid.length)%noiseGrid.length];
    return (v(x0,y0)*(1-tx)+v(x0+1,y0)*tx)*(1-ty)+(v(x0,y0+1)*(1-tx)+v(x0+1,y0+1)*tx)*ty;
  };
  // Organic biome ecotones: instead of a single hard grid edge, create a
  // several-tile transition belt. Low-frequency noise forms broad patches,
  // so neighboring ground palettes interleave naturally rather than checkerboard.
  const biomeAt = (x:number,y:number):BiomeId => {
    const wx = x + (noise(x + 510, y + 170, 18) - 0.5) * 13;
    const wy = y + (noise(x + 190, y + 630, 18) - 0.5) * 13;
    const bx = Math.max(0, Math.min(WORLD_REGIONS - 1, Math.floor(wx / REGION)));
    const by = Math.max(0, Math.min(WORLD_REGIONS - 1, Math.floor(wy / REGION)));
    const base = biomeGrid[by * 3 + bx];
    const band = 7; // transition width in tiles on either side of a region edge
    const candidates: { biome: BiomeId; influence: number; salt: number }[] = [];
    const localX = wx - bx * REGION, localY = wy - by * REGION;
    if (bx < WORLD_REGIONS - 1 && REGION - localX < band) {
      const d = REGION - localX;
      const field = noise(x + 1100, y + 2100, 5);
      candidates.push({ biome: biomeGrid[by * 3 + bx + 1], influence: (1 - d / band) * 0.72, salt: field });
    }
    if (bx > 0 && localX < band) {
      const d = localX;
      const field = noise(x + 3100, y + 4100, 5);
      candidates.push({ biome: biomeGrid[by * 3 + bx - 1], influence: (1 - d / band) * 0.72, salt: field });
    }
    if (by < WORLD_REGIONS - 1 && REGION - localY < band) {
      const d = REGION - localY;
      const field = noise(x + 5100, y + 6100, 5);
      candidates.push({ biome: biomeGrid[(by + 1) * 3 + bx], influence: (1 - d / band) * 0.72, salt: field });
    }
    if (by > 0 && localY < band) {
      const d = localY;
      const field = noise(x + 7100, y + 8100, 5);
      candidates.push({ biome: biomeGrid[(by - 1) * 3 + bx], influence: (1 - d / band) * 0.72, salt: field });
    }
    // Only switch where the broad noise patch crosses the distance-weighted
    // threshold. This leaves coherent tongues and coves of each biome.
    const chosen = candidates
      .filter(c => c.salt > 1 - c.influence)
      .sort((a,b) => b.influence - a.influence)[0];
    return chosen?.biome ?? base;
  };
  const size=MW*MH;
  const CW=MW+1, CH=MH+1;
  const waterCorners=new Array<boolean>(CW*CH).fill(false);
  const cliffCorners=new Array<boolean>(CW*CH).fill(false);
  const pathCorners=new Array<boolean>(CW*CH).fill(false);
  const water=new Array<number>(size).fill(0), path=new Array<number>(size).fill(0), road=new Array<number>(size).fill(0), cliff=new Array<number>(size).fill(0);
  const ground=new Array<number>(size), biomes=new Array<BiomeId>(size);
  const land=(x:number,y:number) => {
    const dx=(x-MW/2)/(MW*0.49), dy=(y-MH/2)/(MH*0.49);
    const coast=Math.sqrt(dx*dx+dy*dy);
    return coast < 0.91 + (noise(x+81,y+33,22)-0.5)*0.12;
  };
  const setCorner=(grid:boolean[],x:number,y:number)=>{
    if(x>=0&&y>=0&&x<=MW&&y<=MH) grid[y*CW+x]=true;
  };
  const nearCorner=(grid:boolean[],x:number,y:number,r:number)=>{
    for(let oy=-r;oy<=r;oy++) for(let ox=-r;ox<=r;ox++)
      if(grid[(y+oy)*CW+x+ox]) return true;
    return false;
  };
  const riverCenter=(y:number)=>MW*0.5+Math.sin(y/23)*12+Math.sin(y/41)*7;
  for(let y=0;y<=MH;y++) for(let x=0;x<=MW;x++){
    const biome=biomeAt(Math.min(x,MW-1),Math.min(y,MH-1));
    const inlandLake=noise(x+210,y+90,11)>(biome==="hollow-marsh"?0.78:0.91)&&noise(x,y,4)>0.48;
    const river=Math.abs(x-riverCenter(y))<=2.1&&y>7&&y<MH-7;
    if(!land(x,y)||inlandLake||river) setCorner(waterCorners,x,y);
  }
  // Match the demo's Wang-corner generation exactly: each tile mask is made
  // from its four surrounding corner samples (TL=1, TR=2, BL=4, BR=8).
  const masks=(grid:boolean[])=>{
    const out:number[]=[];
    for(let y=0;y<MH;y++) for(let x=0;x<MW;x++)
      out.push((grid[y*CW+x]?1:0)|(grid[y*CW+x+1]?2:0)|(grid[(y+1)*CW+x]?4:0)|(grid[(y+1)*CW+x+1]?8:0));
    return out;
  };
  // Elevated plateaus use the same corner-mask system and avoid water edges
  // and the protected starting clearing, as in the original demo generator.
  const sx=Math.floor(MW/2), sy=Math.floor(MH/2);
  for(let y=2;y<MH;y++) for(let x=2;x<MW;x++){
    const nearStart=Math.hypot(x-sx,y-sy)<12;
    if(!nearStart&&!nearCorner(waterCorners,x,y,2)&&noise(x+50,y+50,5)>0.7)
      setCorner(cliffCorners,x,y);
  }
  const waterMasks=masks(waterCorners);
  const cliffMasks=masks(cliffCorners);
  for(let y=0;y<MH;y++) for(let x=0;x<MW;x++){
    const k=y*MW+x,biome=biomeAt(x,y);biomes[k]=biome;
    const n=noise(x+30,y+70,4);
    ground[k]=biome==="frostpeak"?(n>.7?3:1):biome==="sunken-sands"?(n>.72?5:0):biome==="hollow-marsh"?(n>.72?4:2):Math.floor(n*4);
    water[k]=waterMasks[k];
    cliff[k]=cliffMasks[k];
  }
  // Keep a guaranteed walkable starting clearing; this is a small local edit
  // to the corner grids, then masks are rebuilt so visuals and collision agree.
  for(let y=sy-4;y<=sy+4;y++) for(let x=sx-4;x<=sx+4;x++){
    if(x<0||y<0||x>CW-1||y>CH-1) continue;
    waterCorners[y*CW+x]=false;
    cliffCorners[y*CW+x]=false;
  }
  const finalWater=masks(waterCorners), finalCliff=masks(cliffCorners);
  for(let k=0;k<size;k++){water[k]=finalWater[k];cliff[k]=finalCliff[k];}
  const start={x:sx*TS+TS/2,y:(sy+3)*TS};
  const world:World={water,path,road,cliff,ground,biomes,bridges:new Set(),props:[],spawns:[],start};
  const taken:{x:number;y:number;r:number}[]=[];
  const put=(group:string,id:string,x:number,y:number,kind:Placed["kind"]="prop",r=22)=>{
    if(!propGroups[group]?.[id]) return;
    world.props.push({group,id,x:Math.round(x),y:Math.round(y),kind}); taken.push({x,y,r});
  };
  put("structures","campfire",start.x,start.y+54,"prop",40);
  const isFree=(x:number,y:number,r:number)=>{
    const tx=Math.floor(x/TS),ty=Math.floor(y/TS),k=ty*MW+tx;
    if(tx<2||ty<2||tx>=MW-2||ty>=MH-2||water[k]||cliff[k]) return false;
    if(Math.hypot(x-start.x,y-start.y)<145) return false;
    return !taken.some(t=>Math.hypot(t.x-x,t.y-y)<t.r+r);
  };
  for(let rz=0;rz<WORLD_REGIONS;rz++) for(let rx=0;rx<WORLD_REGIONS;rx++){
    const biome=biomeGrid[rz*3+rx], entries=Object.entries(propGroups[biome]??{});
    const pick=(test:(id:string,p:(typeof entries)[number][1])=>boolean)=>entries.filter(([id,p])=>test(id,p)).map(([id])=>id);
    const scatter=(count:number,ids:string[],radius:number,kind:Placed["kind"]="prop")=>{
      if(!ids.length)return;
      for(let n=0,tries=0;n<count&&tries<count*35;tries++){
        const x=(rx*REGION+3+rand()*(REGION-6))*TS,y=(rz*REGION+3+rand()*(REGION-6))*TS;
        if(!isFree(x,y,radius))continue;
        put(biome,ids[Math.floor(rand()*ids.length)],x,y,kind,radius); n++;
      }
    };
    // Resource nodes live in the dedicated "resources" atlas group, not in
    // the active biome group. Keep them in the same biome-region placement
    // pass, but register them with their real group so gathering can find them.
    const scatterResources=(count:number,ids:string[],radius:number)=>{
      if(!ids.length)return;
      for(let n=0,tries=0;n<count&&tries<count*45;tries++){
        const x=(rx*REGION+3+rand()*(REGION-6))*TS,y=(rz*REGION+3+rand()*(REGION-6))*TS;
        if(!isFree(x,y,radius))continue;
        const id=ids[Math.floor(rand()*ids.length)];
        if(!propGroups.resources?.[id])continue;
        put("resources",id,x,y,"prop",radius); n++;
      }
    };
    scatter(42,pick((_,p)=>!!p.layers),30,"tree");
    scatter(14,pick((id,p)=>!!p.file?.includes("/rocks/")&&!id.startsWith("wall")),20);
    // Keep mineral deposits scarce and finite: two veins per biome region.
    // Gatherable plants and wood remain more common, but never respawn in a saved world.
    scatterResources(8,["node-wood","node-herb","node-berries","node-fiber"],18);
    scatterResources(2,["node-stone","node-iron","node-copper","node-gold","node-coal","node-crystal"],24);
    scatter(42,pick((id,p)=>!!p.file?.includes("/vegetation/")&&!p.frames&&!id.startsWith("flower")&&!id.startsWith("lily")),13);
    scatter(48,pick(id=>id.startsWith("flower")),7);
    scatter(170,pick((_,p)=>!!p.frames),2,"tuft");
    const creaturesHere=Object.entries(creatures).filter(([,c])=>c.biome===biome).map(([id])=>id);
    for(const id of creaturesHere){
      const x=(rx*REGION+10+rand()*(REGION-20))*TS,y=(rz*REGION+10+rand()*(REGION-20))*TS;
      if(isFree(x,y,12)) world.spawns.push({id,x,y});
    }
  }
  return world;
}
