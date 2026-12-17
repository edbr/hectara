export const national = {
  flood: { layer:"CCAR:BC250_2025_hid_terreno_sujeito_inundacao_a", min:4, max:12 },
  water: { layer:"CCAR:BC250_2025_hid_trecho_drenagem_l", min:7, max:13 },
  protected: { layer:"CGEO:C04_UnidadeConservacao", min:4, max:12 },
  cover: { layer:"CREN:vegetacao_area_brasil", min:6, max:12 },
  use: { layer:"CREN:Cobertura_uso_terra_2020_Brasil_serie_revisada", min:6, max:11 },
};

const wms = "https://geoservicos.ibge.gov.br/geoserver/ows?service=WMS&version=1.1.1&format=image/png";
export function nationalSource(key:keyof typeof national) {
  const {layer,min,max} = national[key];
  return {
    min,max,
    tile:wms+"&request=GetMap&transparent=true&srs=EPSG:3857&width=512&height=512&layers="+layer+"&bbox={bbox-epsg-3857}",
    legend:wms+"&request=GetLegendGraphic&layer="+layer,
  };
}

export const terrain = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/";
export const terrainCredit = '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen Terrain Tiles</a>';
export const grades = [
  [0,"#448d65"],[5,"#a8ca66"],[10,"#f1cc54"],[20,"#ed873e"],[30,"#ae3538"],
] as const;

// Central differences on the elevation grid, with one-sided samples on tile edges.
export function shadeSlope(pixels:Uint8ClampedArray,size:number,z:number,tileY:number) {
  const heights = new Float32Array(size*size);
  for (let i=0;i<heights.length;i++) {
    heights[i] = pixels[4*i]*256 + pixels[4*i+1] + pixels[4*i+2]/256 - 32768;
  }
  const colors = grades.map(([,hex])=>parseInt(hex.slice(1),16));
  const world = size*2**z;
  for (let y=0;y<size;y++) {
    const scale = 40075016.686/world/Math.cosh(Math.PI*(1-2*(tileY*size+y+0.5)/world));
    const up = y>0 ? size : 0, down = y<size-1 ? size : 0;
    for (let x=0;x<size;x++) {
      const i = y*size+x;
      const left = x>0 ? 1 : 0, right = x<size-1 ? 1 : 0;
      const dx = (heights[i+right]-heights[i-left])/(left+right);
      const dy = (heights[i+down]-heights[i-up])*size/(up+down);
      const angle = Math.atan(Math.hypot(dx,dy)/scale)*180/Math.PI;
      let grade = 0;
      while (grade+1<grades.length && angle>=grades[grade+1][0]) grade++;
      const rgb = colors[grade];
      pixels[4*i] = rgb>>16;
      pixels[4*i+1] = (rgb>>8)&255;
      pixels[4*i+2] = rgb&255;
    }
  }
}

export async function slopeTile({url}:{url:string},controller:AbortController) {
  const path = url.slice("slope://".length);
  const [zoom,,row] = path.split("/");
  const response = await fetch(terrain+path,{signal:controller.signal});
  if (!response.ok) throw new Error("Elevation tile unavailable");
  const bitmap = await createImageBitmap(await response.blob(),{colorSpaceConversion:"none"});
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = bitmap.width;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap,0,0);
  bitmap.close();
  const image = ctx.getImageData(0,0,canvas.width,canvas.height);
  shadeSlope(image.data,canvas.width,Number(zoom),parseInt(row,10));
  ctx.putImageData(image,0,0);
  const blob = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
  if (!blob) throw new Error("Slope rendering failed");
  return {data:await blob.arrayBuffer()};
}
