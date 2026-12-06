function appLogo(size){
  return '<img class="replovaGlyph" alt="" width="'+size+'" height="'+size+'" src="'+LOGO+'">';
}
function themeControl(){
  const dark=db.theme==="dark";
  return '<button class="modeSwitch" type="button" role="switch" aria-label="Dark mode" aria-checked="'+dark+'" title="Switch to '+(dark?"light":"dark")+' mode"'+a("theme")+'><span>'+icon("sun",13)+'</span><span>'+icon("moon",13)+'</span></button>';
}

