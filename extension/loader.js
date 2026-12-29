// Loads the current version from the site. Left out of the store package, where code from elsewhere is not allowed.
(() => {
  const script = document.createElement("script");
  // app.js looks for this id to know that the site's copy is on its way.
  script.id = "kripto-takip-app";
  script.src = "https://kripto-takip-sable.vercel.app/eklenti/app.js";
  script.addEventListener("error", () => script.remove());
  document.documentElement.append(script);
})();
