/** Seeded, seamless continental world split into distinct biome regions. */
import { BiomeId, creatures, propGroups } from "./pack";

export const TS = 32;
export const REGION = 48;
export const MW = REGION * 3;
export const MH = REGION * 3;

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
  "frostpeak", "greenwood", "forgotten-kingdom",
  "sunken-sands", "greenwood", "hollow-marsh",
  "sunken-sands", "forgotten-kingdom", "hollow-marsh",
];

const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function generate(_startingBiome: BiomeId = "greenwood", seed = 7): World {
  const rand = mulberry(seed);
  const noiseGrid = Array.from({ length: 4096 }, () => rand());
  const noise = (x: number, y: number, scale: number) => {
    const gx=x/scale, gy=y/scale, x0=Math.floor(gx), y0=Math.floor(gy), tx=gx-x0, ty=gy-y0;
    const v=(i:number,j:number)=>noiseGrid[((i*73+j*151)%noiseGrid.length+noiseGrid.length)%noiseGrid.length];
    return (v(x0,y0)*(1-tx)+v(x0+1,y0)*tx)*(1-ty)+(v(x0,y0+1)*(1-tx)+v(x0+1,y0+1)*tx)*ty;
  };
  // Warp region borders with low-frequency noise so biome boundaries are organic,
  // not perfectly straight 48-tile grid seams.
  const biomeAt = (x:number,y:number):BiomeId => {
    const wx = x + (noise(x + 510, y + 170, 15) - 0.5) * 10;
    const wy = y + (noise(x + 190, y + 630, 15) - 0.5) * 10;
    const bx = Math.max(0, Math.min(2, Math.floor(wx / REGION)));
    const by = Math.max(0, Math.min(2, Math.floor(wy / REGION)));
    return BIOME_GRID[by * 3 + bx];
  };
  const size=MW*MH;
  const water=new Array<number>(size).fill(0), path=new Array<number>(size).fill(0), road=new Array<number>(size).fill(0), cliff=new Array<number>(size).fill(0);
  const ground=new Array<number>(size), biomes=new Array<BiomeId>(size);
  const land=(x:number,y:number) => {
    const dx=(x-MW/2)/(MW*0.49), dy=(y-MH/2)/(MH*0.49);
    const coast=Math.sqrt(dx*dx+dy*dy);
    // Broad, low-frequency coastline variation avoids one-tile sawtooth bays.
    return coast < 0.91 + (noise(x+81,y+33,22)-0.5)*0.12;
  };
  for(let y=0;y<MH;y++) for(let x=0;x<MW;x++){
    const k=y*MW+x, biome=biomeAt(x,y); biomes[k]=biome;
    const inlandLake=noise(x+210,y+90,11)>(biome==="hollow-marsh"?0.78:0.91) && noise(x,y,4)>0.48;
    // A wider, slowly meandering river gives the shoreline atlas room to form
    // proper banks instead of a one- or two-tile diagonal ribbon.
    const riverCenter = MW*0.5 + Math.sin(y/23)*12 + Math.sin(y/41)*7 + (noise(x+800,y+400,18)-0.5)*3;
    const river = Math.abs(x-riverCenter) < 2.35 && y>7 && y<MH-7;
    if(!land(x,y)||inlandLake||river) water[k]=15;
    const n=noise(x+30,y+70,4);
    ground[k]=biome==="frostpeak" ? (n>.7?3:1) : biome==="sunken-sands" ? (n>.72?5:0) : biome==="hollow-marsh" ? (n>.72?4:2) : Math.floor(n*4);
    // Elevated ground is a continuous plateau field, not scattered single tiles.
    if(land(x,y) && noise(x+405,y+260,9) > 0.69) cliff[k]=15;
  }
  // Convert the raw water/elevation fields into the 4-corner masks used
  // by the pack's 4x4 autotile atlases. Each bit represents one tile corner.
  const wet = water.map(v => v !== 0);
  const high = cliff.map(v => v !== 0);
  const cornerMask = (field:boolean[], x:number, y:number) => {
    const at=(cx:number,cy:number) => {
      let count=0;
      for(let oy=cy-1;oy<=cy;oy++) for(let ox=cx-1;ox<=cx;ox++)
        if(ox>=0&&oy>=0&&ox<MW&&oy<MH&&field[oy*MW+ox]) count++;
      return count>=2;
    };
    return (at(x,y)?1:0)|(at(x+1,y)?2:0)|(at(x,y+1)?4:0)|(at(x+1,y+1)?8:0);
  };
  for(let y=0;y<MH;y++) for(let x=0;x<MW;x++){
    const k=y*MW+x;
    if(wet[k]) water[k]=cornerMask(wet,x,y);
    if(high[k] || cornerMask(high,x,y)) cliff[k]=cornerMask(high,x,y);
  }

  // Find a genuinely walkable starting tile, then reserve a clear camp area.
  // Spawn safety is applied after terrain masks so no cliff/water mask can
  // accidentally leave the player standing on an elevated or blocked tile.
  const cx=Math.floor(MW/2), cy=Math.floor(MH/2);
  let sx=cx, sy=cy, best=Infinity;
  for(let radius=0;radius<24;radius++){
    for(let oy=-radius;oy<=radius;oy++) for(let ox=-radius;ox<=radius;ox++){
      if(Math.max(Math.abs(ox),Math.abs(oy))!==radius) continue;
      const tx=cx+ox, ty=cy+oy;
      if(tx<5||ty<5||tx>=MW-5||ty>=MH-5) continue;
      const k=ty*MW+tx;
      if(water[k]!==0 || cliff[k]!==0) continue;
      const score=ox*ox+oy*oy;
      if(score<best){best=score;sx=tx;sy=ty;}
    }
    if(best<Infinity) break;
  }
  for(let oy=-3;oy<=3;oy++) for(let ox=-3;ox<=3;ox++){
    const tx=sx+ox, ty=sy+oy;
    if(tx<0||ty<0||tx>=MW||ty>=MH) continue;
    const k=ty*MW+tx;
    water[k]=0;
    cliff[k]=0;
  }
  const start={x:sx*TS+TS/2,y:sy*TS+TS/2};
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
  for(let rz=0;rz<3;rz++) for(let rx=0;rx<3;rx++){
    const biome=BIOME_GRID[rz*3+rx], entries=Object.entries(propGroups[biome]??{});
    const pick=(test:(id:string,p:(typeof entries)[number][1])=>boolean)=>entries.filter(([id,p])=>test(id,p)).map(([id])=>id);
    const scatter=(count:number,ids:string[],radius:number,kind:Placed["kind"]="prop")=>{
      if(!ids.length)return;
      for(let n=0,tries=0;n<count&&tries<count*35;tries++){
        const x=(rx*REGION+3+rand()*(REGION-6))*TS,y=(rz*REGION+3+rand()*(REGION-6))*TS;
        if(!isFree(x,y,radius))continue;
        put(biome,ids[Math.floor(rand()*ids.length)],x,y,kind,radius); n++;
      }
    };
    scatter(42,pick((_,p)=>!!p.layers),30,"tree");
    scatter(14,pick((id,p)=>!!p.file?.includes("/rocks/")&&!id.startsWith("wall")),20);
    scatter(11,["node-stone","node-iron","node-copper","node-gold","node-coal","node-crystal","node-wood","node-herb"],21);
    scatter(30,pick((id,p)=>!!p.file?.includes("/vegetation/")&&!p.frames&&!id.startsWith("flower")&&!id.startsWith("lily")),16);
    scatter(38,pick(id=>id.startsWith("flower")),8);
    scatter(65,pick((_,p)=>!!p.frames),5,"tuft");
    const creaturesHere=Object.entries(creatures).filter(([,c])=>c.biome===biome).map(([id])=>id);
    for(const id of creaturesHere){
      const x=(rx*REGION+10+rand()*(REGION-20))*TS,y=(rz*REGION+10+rand()*(REGION-20))*TS;
      if(isFree(x,y,12)) world.spawns.push({id,x,y});
    }
  }
  return world;
}
