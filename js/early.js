// Blaze Kick - korai inicializálás
// A manifest.json és sw.js mostantól VALÓDI fájlok a repóban (nem inline blob),
// mert a Play Store-os TWA csomag (com.blazestudio.blazekick) ezekre épül.

// Landscape zárolás (ahol a böngésző engedi)
if (screen.orientation && screen.orientation.lock) {
  screen.orientation.lock('landscape').catch(function(){});
}

// Service Worker regisztráció - a repóban lévő sw.js fájlt használja
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function() {
    navigator.serviceWorker.register('sw.js').then(function(reg) {
      // minden indításkor rákérdez, van-e új verzió (ne csak 24 óránként)
      try { reg.update(); } catch (e) {}
    }).catch(function(err) {
      console.warn('SW regisztráció sikertelen:', err);
    });
  });
}

// Új verzió érkezett (az új sw átvette az oldalt): egyszer újratöltünk,
// így egyetlen megnyitás elég a frissítéshez. Meccs közben NEM — akkor majd a következő indításkor.
if ('serviceWorker' in navigator) {
  var hadController = !!navigator.serviceWorker.controller;   // első látogatásnál nincs mit frissíteni
  navigator.serviceWorker.addEventListener('controllerchange', function() {
    if (!hadController || window.__bkReloaded) return;
    var playing = (typeof running !== 'undefined' && running) || (typeof paused !== 'undefined' && paused);
    if (playing) return;
    window.__bkReloaded = true;
    location.reload();
  });
}
