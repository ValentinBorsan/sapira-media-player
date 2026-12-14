function isPhoto(file) {
  return (
    /^image\//.test(file.type) ||
    /\.(jpe?g|jfif|png|webp|avif|gif|bmp|ico|heic|heif|tiff?)$/i.test(file.name)
  );
}

// Crop in the oriented image coordinate system. Offsets are constrained to the image.
function sapiraPhotoGeometry(w,h,ratio,free,angle) {
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const cw=free?w*clamp(free.w,10,100)/100:Math.min(w,h*(Number(ratio)||w/h));
  const ch=free?h*clamp(free.h,10,100)/100:Math.min(h,w/(Number(ratio)||w/h));
  const x=free?(w-cw)/2*clamp(free.x,-100,100)/100:0;
  const y=free?(h-ch)/2*clamp(free.y,-100,100)/100:0;
  const c=Math.abs(Math.cos(angle)), q=Math.abs(Math.sin(angle));
  return {cw,ch,x,y,zoom:Math.max(c+q*h/w,c+q*w/h,1)};
}
// Simple luminance-weighted tone controls, not RAW highlight recovery.
function sapiraPhotoTone(data, temperature, tint, highlights, shadows) {
  for(let i=0;i<data.length;i+=4){
    const r=data[i],g=data[i+1],b=data[i+2];
    const l=(.2126*r+.7152*g+.0722*b)/255;
    const tone=.65*(highlights*l*l+shadows*(1-l)*(1-l));
    data[i]=r+tone+temperature*.32+tint*.13;
    data[i+1]=g+tone-tint*.25;
    data[i+2]=b+tone-temperature*.32+tint*.13;
  }
  return data;
}

function sapiraPhotoExif(buffer) {
  const d=new DataView(buffer);if(d.byteLength<4||d.getUint16(0)!==0xffd8)return {};
  try{for(let p=2;p+4<=d.byteLength;){
    if(d.getUint8(p)!==255)break;const marker=d.getUint8(p+1);if(marker===0xda||marker===0xd9)break;const len=d.getUint16(p+2);if(len<2||p+2+len>d.byteLength)break;
    if(marker===0xe1&&len>=16&&d.getUint32(p+4)===0x45786966&&d.getUint16(p+8)===0){
      const base=p+10,end=p+2+len,le=d.getUint16(base)===0x4949;
      if(!le&&d.getUint16(base)!==0x4d4d)return {};
      const u16=o=>{if(o<base||o+2>end)throw Error("EXIF bounds");return d.getUint16(o,le);};
      const u32=o=>{if(o<base||o+4>end)throw Error("EXIF bounds");return d.getUint32(o,le);};
      if(u16(base+2)!==42)return {};
      const out={};let exif=0;
      function walk(offset,root){if(!offset)return;const start=base+offset,count=Math.min(u16(start),128);for(let i=0;i<count;i++){
        const e=start+2+i*12;if(e+12>end)break;const tag=u16(e),type=u16(e+2),n=u32(e+4);
        if(root&&tag===0x8769&&type===4&&n===1){exif=u32(e+8);continue;}
        const key=root?({271:"make",272:"model",306:"date"})[tag]:({36867:"dateTaken",34855:"iso"})[tag];if(!key)continue;
        if(type===2&&n>0&&n<=256){const at=n<=4?e+8:base+u32(e+8);if(at<base||at+n>end)continue;out[key]=new TextDecoder().decode(new Uint8Array(buffer,at,n)).replace(/\0.*$/s,"").trim();}
        else if(key==="iso"&&n===1&&(type===3||type===4))out.iso=type===3?u16(e+8):u32(e+8);
      }}
      walk(u32(base+4),true);walk(exif,false);return out;
    }p+=2+len;
  }}catch{}return {};
}

function createPhotoEditor(byId, showStatus) {
  const preview = byId("photo-preview");
  const before = byId("photo-before");
  const wrapper = byId("photo-zoom-wrap");
  const tools = byId("photo-tools");
  const crop = byId("photo-crop");
  const brightness = byId("photo-brightness");
  const contrast = byId("photo-contrast");
  const saturation = byId("photo-saturation");
  const hue = byId("photo-hue");
  const sepia = byId("photo-sepia");
  const vignette = byId("photo-vignette");
  const dimensions = byId("photo-dimensions");
  const brightnessValue = byId("photo-brightness-value");
  const contrastValue = byId("photo-contrast-value");
  const saturationValue = byId("photo-saturation-value");
  const hueValue = byId("photo-hue-value");
  const sepiaValue = byId("photo-sepia-value");
  const vignetteValue = byId("photo-vignette-value");
  const flip = byId("photo-flip");
  const compareBtn = byId("photo-compare");
  const save = byId("photo-save");

  const extraIds=["temperature","tint","highlights","shadows","straighten","crop-w","crop-h","crop-x","crop-y"];
  const defaults={temperature:0,tint:0,highlights:0,shadows:0,straighten:0,"crop-w":100,"crop-h":100,"crop-x":0,"crop-y":0};
  const extra=Object.fromEntries(extraIds.map(k=>[k,byId("photo-"+k)]));
  const val=k=>Number(extra[k]?.value ?? defaults[k]);
  const split=byId("photo-split"), histogram=byId("photo-histogram"), undo=byId("photo-undo"), redo=byId("photo-redo");
  const editControls=[crop,brightness,contrast,saturation,hue,sepia,vignette,...Object.values(extra)].filter(Boolean);
  let sourceFile=null,sourceExif={};
  function inspector(){const dl=byId("photo-inspector-data");if(!dl||!sourceFile||!source?.naturalWidth)return;dl.replaceChildren();const lang=document.documentElement.lang;const t=k=>typeof labels!=="undefined"?(labels[lang]?.[k]||labels.en?.[k]||k):k;const entries=[["photoSourceSize",`${source.naturalWidth} × ${source.naturalHeight} px`],["photoFileSize",`${(sourceFile.size/1024).toFixed(1)} KiB`]];if(sourceExif.make||sourceExif.model)entries.push(["photoCamera",[sourceExif.make,sourceExif.model].filter(Boolean).join(" ")]);if(sourceExif.dateTaken||sourceExif.date)entries.push(["photoTaken",sourceExif.dateTaken||sourceExif.date]);if(sourceExif.iso)entries.push(["photoIso",String(sourceExif.iso)]);if(entries.length===2)entries.push(["photoNoExif",""]);for(const [k,v] of entries){const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=t(k);dd.textContent=v;dl.append(dt,dd);}}
  let past=[],future=[],baseline=null,frame=0;
  function snapshot(){return {turns,mirrored,values:editControls.map(el=>el.value)};}
  function historyButtons(){if(undo)undo.disabled=!past.length;if(redo)redo.disabled=!future.length;}
  function commit(){if(!source?.naturalWidth)return;const next=snapshot();if(baseline&&JSON.stringify(next)!==JSON.stringify(baseline)){past.push(baseline);if(past.length>30)past.shift();future=[];}baseline=next;historyButtons();}
  function restore(state){turns=state.turns;mirrored=state.mirrored;editControls.forEach((el,i)=>el.value=state.values[i]);flip?.setAttribute("aria-pressed",String(mirrored));baseline=snapshot();redraw();historyButtons();}
  undo?.addEventListener("click",()=>{commit();if(past.length){future.push(baseline);restore(past.pop());}});
  redo?.addEventListener("click",()=>{if(future.length){past.push(baseline);restore(future.pop());}});
  tools?.querySelectorAll("[data-photo-tab-btn]").forEach(btn=>btn.addEventListener("click",()=>{tools.dataset.photoTab=btn.dataset.photoTabBtn;tools.querySelectorAll("[data-photo-tab-btn]").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));}));
  function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;redraw();});}
  function resetHistory(){past=[];future=[];baseline=null;historyButtons();}
  function paintRanges(){tools?.querySelectorAll("input[type=range]").forEach(el=>{const lo=Number(el.min),hi=Number(el.max);el.style.setProperty("--photo-progress",(100*(Number(el.value)-lo)/(hi-lo||1))+"%");});}
  function updateSplit(){paintRanges();const n=Number(split?.value||0);wrapper?.classList.toggle("is-split",n>0&&!showingBefore);wrapper?.style.setProperty("--photo-split",n+"%");const output=byId("photo-split-value");if(output)output.value=n?n+"%":({en:"Off",ro:"Oprit",it:"Disattivato"}[document.documentElement.lang]||"Off");if(n>0&&!showingBefore&&source?.naturalWidth)draw(before,1440,1500000,false,"aligned");}
  split?.addEventListener("input",updateSplit);
  function updateHistogram(){if(!histogram||!preview?.width)return;const sample=document.createElement("canvas");sample.width=96;sample.height=96;const c=sample.getContext("2d",{willReadFrequently:true});c.drawImage(preview,0,0,96,96);const data=c.getImageData(0,0,96,96).data;const bins=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)];for(let i=0;i<data.length;i+=4){if(data[i+3])for(let j=0;j<3;j++)bins[j][data[i+j]]++;}const ctx=histogram.getContext("2d");const w=histogram.width,h=histogram.height;ctx.clearRect(0,0,w,h);const max=Math.max(1,...bins.flatMap(x=>Array.from(x)));bins.forEach((b,j)=>{ctx.beginPath();ctx.moveTo(0,h);for(let i=0;i<256;i++)ctx.lineTo(i*w/255,h-2-(h-4)*Math.sqrt(b[i]/max));ctx.lineTo(w,h);ctx.closePath();ctx.fillStyle=["#fa777766","#70e1a266","#80aaff66"][j];ctx.fill();ctx.strokeStyle=["#fa7777","#70e1a2","#80aaff"][j];ctx.stroke();});}

  let source;
  let turns = 0;
  let mirrored = false;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let isPanning = false;
  let panStartX = 0;
  let panStartY = 0;
  let panStartPanX = 0;
  let panStartPanY = 0;
  let showingBefore = false;

  function applyTransform() {
    if (!wrapper) return;
    wrapper.style.setProperty("--zoom", zoom);
    wrapper.style.setProperty("--pan-x", `${panX}px`);
    wrapper.style.setProperty("--pan-y", `${panY}px`);
    wrapper.classList.toggle("is-zoomed", zoom > 1.01);
  }

  function clampPan() {
    if (zoom <= 1.01) {
      panX = 0;
      panY = 0;
      return;
    }
    const maxPan = 400 * (zoom - 1);
    panX = Math.max(-maxPan, Math.min(maxPan, panX));
    panY = Math.max(-maxPan, Math.min(maxPan, panY));
  }

  function draw(canvas, maxSide, maxPixels, opaque = false, mode="edited") {
    if (!canvas || !source?.naturalWidth) return;
    const original=mode==="original", edited=mode==="edited";
    const rotation=original?0:turns, mirror=!original&&mirrored;
    const sideways=rotation%2===1;
    const width=sideways?source.naturalHeight:source.naturalWidth;
    const height=sideways?source.naturalWidth:source.naturalHeight;
    const angle=original?0:val("straighten")*Math.PI/180;
    const free=!original&&crop?.value==="free"?{w:val("crop-w"),h:val("crop-h"),x:val("crop-x"),y:val("crop-y")}:null;
    const g=sapiraPhotoGeometry(width,height,original?0:crop?.value,free,angle);
    const scale=Math.min(1,maxSide/Math.max(g.cw,g.ch),Math.sqrt(maxPixels/(g.cw*g.ch)));
    canvas.width=Math.max(1,Math.floor(g.cw*scale));canvas.height=Math.max(1,Math.floor(g.ch*scale));
    const context=canvas.getContext("2d");
    if(opaque){context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);}
    context.save();
    if(edited)context.filter=[`brightness(${brightness?.value??100}%)`,`contrast(${contrast?.value??100}%)`,`saturate(${saturation?.value??100}%)`,`sepia(${sepia?.value??0}%)`,`hue-rotate(${hue?.value??0}deg)`].join(" ");
    context.translate(canvas.width/2-g.x*scale,canvas.height/2-g.y*scale);
    context.scale(scale,scale);context.rotate(angle);context.scale(mirror?-g.zoom:g.zoom,g.zoom);context.rotate(rotation*Math.PI/2);
    context.drawImage(source,-source.naturalWidth/2,-source.naturalHeight/2);context.restore();
    if(edited&&["temperature","tint","highlights","shadows"].some(k=>val(k)!==0)){
      for(let y=0;y<canvas.height;y+=128){const img=context.getImageData(0,y,canvas.width,Math.min(128,canvas.height-y));sapiraPhotoTone(img.data,val("temperature"),val("tint"),val("highlights"),val("shadows"));context.putImageData(img,0,y);}
    }
    // Vignette overlay
    const vig = edited ? Number(vignette?.value ?? 0) : 0;
    if (vig > 0) {
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const maxR = Math.hypot(canvas.width, canvas.height) / 2;
      const grad = context.createRadialGradient(
        cx,
        cy,
        maxR * 0.25,
        cx,
        cy,
        maxR,
      );
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, `rgba(0,0,0,${vig / 100})`);
      context.fillStyle = grad;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  function updateOutputs() {
    for(const k of extraIds){const out=byId("photo-"+k+"-value");if(out)out.value=val(k)+(k==="straighten"?"°":k.startsWith("crop-")?"%":"");}
    const free=byId("photo-free-controls");if(free)free.hidden=crop?.value!=="free";
    const quality=byId("photo-quality-value");if(quality)quality.value=(byId("photo-quality")?.value||92)+"%";

    if (brightnessValue) brightnessValue.value = `${brightness?.value ?? 100}%`;
    if (contrastValue) contrastValue.value = `${contrast?.value ?? 100}%`;
    if (saturationValue) saturationValue.value = `${saturation?.value ?? 100}%`;
    if (hueValue) hueValue.value = `${hue?.value ?? 0}°`;
    if (sepiaValue) sepiaValue.value = `${sepia?.value ?? 0}%`;
    if (vignetteValue) vignetteValue.value = `${vignette?.value ?? 0}%`;
  }

  function redraw() {
    updateOutputs();paintRanges();
    if (!source?.naturalWidth) return;
    draw(preview, 1440, 1_500_000);
    updateHistogram();
    const mini=byId("photo-mini");if(mini){const mc=mini.getContext("2d");mc.clearRect(0,0,mini.width,mini.height);const r=Math.min(mini.width/preview.width,mini.height/preview.height),w=preview.width*r,h=preview.height*r;mc.drawImage(preview,(mini.width-w)/2,(mini.height-h)/2,w,h);}
    const out=byId("photo-output-size");if(out){const side=turns%2===1;const w=side?source.naturalHeight:source.naturalWidth,h=side?source.naturalWidth:source.naturalHeight;const g=sapiraPhotoGeometry(w,h,crop?.value,crop?.value==="free"?{w:val("crop-w"),h:val("crop-h"),x:val("crop-x"),y:val("crop-y")}:null,0);const cap=Number(byId("photo-export-size")?.value)||4096;const scale=Math.min(1,cap/Math.max(g.cw,g.ch),Math.sqrt(16000000/(g.cw*g.ch)));out.textContent=`${Math.max(1,Math.floor(g.cw*scale))} × ${Math.max(1,Math.floor(g.ch*scale))} px`;}
    updateSplit();
    if (dimensions)
      dimensions.textContent = `${source.naturalWidth} × ${source.naturalHeight} px`;
  }

  function drawBeforeFrame() {if(source?.naturalWidth){draw(before,1440,1500000,false,"original");if(before)before.hidden=false;}}
  function setBefore(show) {
    if(showingBefore===show)return;
    showingBefore=show;wrapper?.classList.toggle("is-before",show);
    if(show)drawBeforeFrame();updateSplit();
  }

  function reset() {
    turns = 0;
    mirrored = false;
    if (crop) crop.value = "0";
    if (brightness) brightness.value = "100";
    if (contrast) contrast.value = "100";
    if (saturation) saturation.value = "100";
    if (hue) hue.value = "0";
    if (sepia) sepia.value = "0";
    if (vignette) vignette.value = "0";
    for(const k of extraIds)if(extra[k])extra[k].value=defaults[k];
    if(split)split.value=0;
    zoom = 1;
    panX = 0;
    panY = 0;
    flip?.setAttribute("aria-pressed", "false");
    applyTransform();
    redraw();
  }

  /* ─── Zoom & Pan events (Wheel, Pinch, Drag, Double-tap) ─── */
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let isPinching = false;
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;

  wrapper?.addEventListener(
    "wheel",
    (e) => {
      if (!source?.naturalWidth || showingBefore) return;
      if (e.ctrlKey) return;
      e.preventDefault();
      const oldZoom = zoom;
      const delta = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      zoom = Math.max(1, Math.min(8, zoom * delta));
      if (zoom <= 1.01) {
        panX = 0;
        panY = 0;
      } else if (oldZoom > 1) {
        const scaleRatio = zoom / oldZoom;
        panX *= scaleRatio;
        panY *= scaleRatio;
        clampPan();
      }
      applyTransform();
    },
    { passive: false },
  );

  wrapper?.addEventListener(
    "touchstart",
    (e) => {
      if (!source?.naturalWidth || showingBefore) return;
      if (e.touches.length === 2) {
        e.preventDefault();
        isPinching = true;
        isPanning = false;
        wrapper.classList.remove("is-panning");
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDist = Math.hypot(dx, dy) || 1;
        pinchStartZoom = zoom;
      }
    },
    { passive: false },
  );

  wrapper?.addEventListener(
    "touchmove",
    (e) => {
      if (!isPinching || e.touches.length !== 2) return;
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy) || 1;
      const oldZoom = zoom;
      zoom = Math.max(1, Math.min(8, pinchStartZoom * (dist / pinchStartDist)));
      if (zoom <= 1.01) {
        panX = 0;
        panY = 0;
      } else if (oldZoom > 1) {
        const ratio = zoom / oldZoom;
        panX *= ratio;
        panY *= ratio;
        clampPan();
      }
      applyTransform();
    },
    { passive: false },
  );

  const endTouchPinch = (e) => {
    if (isPinching && (!e.touches || e.touches.length < 2)) {
      isPinching = false;
    }
  };
  wrapper?.addEventListener("touchend", endTouchPinch);
  wrapper?.addEventListener("touchcancel", endTouchPinch);

  wrapper?.addEventListener("pointerdown", (e) => {
    if (!source?.naturalWidth || showingBefore || isPinching) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (zoom <= 1.01) return;
    isPanning = true;
    panStartX = e.clientX;
    panStartY = e.clientY;
    panStartPanX = panX;
    panStartPanY = panY;
    wrapper.classList.add("is-panning");
    try {
      wrapper.setPointerCapture(e.pointerId);
    } catch {}
  });

  wrapper?.addEventListener("pointermove", (e) => {
    if (!isPanning || isPinching) return;
    panX = panStartPanX + (e.clientX - panStartX);
    panY = panStartPanY + (e.clientY - panStartY);
    clampPan();
    applyTransform();
  });

  const endPan = (e) => {
    const moved =
      isPanning &&
      Math.hypot(e.clientX - panStartX, e.clientY - panStartY) > 8;
    if (isPanning) {
      isPanning = false;
      wrapper?.classList.remove("is-panning");
      try {
        wrapper?.releasePointerCapture(e.pointerId);
      } catch {}
    }
    if (
      e.type === "pointerup" &&
      e.pointerType !== "mouse" &&
      !isPinching &&
      !moved &&
      source?.naturalWidth
    ) {
      const now = Date.now();
      const dist = Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY);
      if (now - lastTapTime < 300 && dist < 28) {
        lastTapTime = 0;
        if (zoom > 1.01) {
          zoom = 1;
          panX = 0;
          panY = 0;
        } else {
          zoom = 2.2;
        }
        applyTransform();
      } else {
        lastTapTime = now;
        lastTapX = e.clientX;
        lastTapY = e.clientY;
      }
    }
  };
  wrapper?.addEventListener("pointerup", endPan);
  wrapper?.addEventListener("pointercancel", endPan);

  wrapper?.addEventListener("dblclick", (e) => {
    if (!source?.naturalWidth) return;
    if (e.pointerType && e.pointerType !== "mouse") return;
    if (zoom > 1.01) {
      zoom = 1;
      panX = 0;
      panY = 0;
    } else {
      zoom = 2;
    }
    applyTransform();
  });

  if (compareBtn) {
    const startCompare = (e) => {
      if (!source?.naturalWidth) return;
      e.preventDefault();
      compareBtn.setAttribute("aria-pressed", "true");
      setBefore(true);
    };
    const stopCompare = () => {
      compareBtn.setAttribute("aria-pressed", "false");
      setBefore(false);
    };
    compareBtn.addEventListener("pointerdown", startCompare);
    compareBtn.addEventListener("pointerup", stopCompare);
    compareBtn.addEventListener("pointercancel", stopCompare);
    compareBtn.addEventListener("pointerleave", stopCompare);
    compareBtn.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") startCompare(e);
    });
    compareBtn.addEventListener("keyup", (e) => {
      if (e.key === " " || e.key === "Enter") stopCompare();
    });
    compareBtn.addEventListener("blur", stopCompare);
  }

  /* ─── Tool handlers ─── */
  byId("photo-left")?.addEventListener("click", () => {
    turns = (turns + 3) % 4;
    redraw();
  });
  byId("photo-right")?.addEventListener("click", () => {
    turns = (turns + 1) % 4;
    redraw();
  });
  flip?.addEventListener("click", () => {
    mirrored = !mirrored;
    flip.setAttribute("aria-pressed", String(mirrored));
    redraw();
  });
  byId("photo-reset")?.addEventListener("click", reset);
  for(const el of editControls){el.addEventListener("input",schedule);el.addEventListener("change",()=>{schedule();commit();});}
  for(const id of ["photo-left","photo-right","photo-flip","photo-reset"])byId(id)?.addEventListener("click",commit);
  for(const id of ["photo-quality","photo-export-size","photo-format"])byId(id)?.addEventListener("input",schedule);
  document.addEventListener("sapira:lang",()=>{updateSplit();inspector();});

  return {
    close() {
      source = undefined;sourceFile=null;sourceExif={};
      byId("photo-inspector-data")?.replaceChildren();
      if(frame)cancelAnimationFrame(frame);frame=0;resetHistory();
      if (tools) tools.hidden = true;
      if (dimensions) dimensions.hidden = true;
      if (wrapper) wrapper.hidden = true;
      if (preview) {
        preview.hidden = true;
        preview.width = 1;
        preview.height = 1;
      }
      if (before) {
        before.hidden = true;
        before.width = 1;
        before.height = 1;
      }
      if (save) {
        save.onclick = null;
        save.disabled = false;
      }
      showingBefore = false;
      wrapper?.classList.remove("is-before", "is-zoomed", "is-panning", "is-split");
      reset();
    },
    open(file, url) {
      const image = new Image();
      source = image;sourceFile=file;sourceExif={};
      file.slice(0,262144).arrayBuffer().then(buffer=>{if(source===image){sourceExif=sapiraPhotoExif(buffer);inspector();}}).catch(()=>{});
      image.onload = () => {
        if (source !== image) return;
        zoom = 1;
        panX = 0;
        panY = 0;
        applyTransform();
        resetHistory();baseline=snapshot();inspector();
        redraw();
        if (preview) {
          preview.setAttribute("aria-label", file.name);
          preview.hidden = false;
        }
        if (wrapper) wrapper.hidden = false;
        if (tools) tools.hidden = false;
        if (dimensions) dimensions.hidden = false;
        if (before) before.hidden = false;
      };
      image.onerror = () => {
        if (source === image) showStatus("photoError");
      };
      image.src = url;

      if (save) {
        save.onclick = async () => {
          save.disabled = true;
          try {
            const canvas = document.createElement("canvas");
            const format=byId("photo-format")?.value;
            const jpeg=format==="JPEG", webp=format==="WEBP";
            const mime=jpeg?"image/jpeg":webp?"image/webp":"image/png";
            draw(canvas,Number(byId("photo-export-size")?.value)||4096,16_000_000,jpeg);
            const blob = await new Promise((resolve) =>
              canvas.toBlob(resolve,mime,Number(byId("photo-quality")?.value||92)/100),
            );
            if (!blob) throw new Error("Image encoding failed");
            const downloadUrl = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = downloadUrl;
            link.download =
              file.name.replace(/\.[^.]+$/, "") +
              (blob.type==="image/jpeg"?"-edited.jpg":blob.type==="image/webp"?"-edited.webp":"-edited.png");
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(downloadUrl), 30_000);
          } catch {
            if (source === image) showStatus("exportError");
          } finally {
            if (source === image) save.disabled = false;
          }
        };
      }
    },
    setBefore,
    resetZoom() {
      zoom = 1;
      panX = 0;
      panY = 0;
      applyTransform();
    },
  };
}
