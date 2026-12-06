function businessAvatar(b){
  const initials=(b.profile.brandName||b.name||"?").trim().split(/\s+/).filter(s=>/[\p{L}\p{N}]/u.test(s)).slice(0,2).map(s=>s[0]).join("").toUpperCase();
  const list=b.profile.logos||[];
  return '<span class="avatar businessAvatar"><span>'+esc(initials)+'</span>'+(list.length?'<img data-logo-idx="0" src="'+esc(list[0])+'" referrerpolicy="no-referrer" alt="">':"")+'</span>';
}
document.addEventListener("error",e=>{
  const img=e.target;
  if(!img?.hasAttribute?.("data-logo-idx"))return;
  const next=Number(img.dataset.logoIdx)+1,url=B().profile.logos?.[next];
  if(url){img.dataset.logoIdx=String(next);img.src=url}else img.remove();
},true);
function logoFileField(){
  return field("Logo image",'<input type="file" name="logoFile" accept="image/png,image/jpeg,image/webp">',"PNG, JPEG or WebP, up to 750 KB.");
}
async function readLogo(file){
  if(!file?.size)return "";
  if(file.size>750*1024||!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Choose a PNG, JPEG or WebP under 750 KB.");
  const image=await createImageBitmap(file).catch(()=>{throw Error("This image could not be opened.")});
  const ratio=Math.min(1,160/Math.max(image.width,image.height)),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
  canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);image.close();
  return canvas.toDataURL("image/png");
}
