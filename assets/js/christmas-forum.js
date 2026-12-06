{{- if in (slice "on" "auto") . -}}
{{- $hats := resources.Get "js/christmas-hats.js" | fingerprint -}}
{{- $image := resources.Get "js/christmas/hats/hat1.png" | fingerprint -}}
(() => {
    {{ (resources.Get "js/christmas-season.js").Content }}
    const scriptUrl = document.currentScript.src;
    const hatsUrl = new URL({{ $hats.RelPermalink | jsonify }}, scriptUrl);
    const hatImage = new URL({{ $image.RelPermalink | jsonify }}, scriptUrl);
    let stop;
    let pendingScript;

    function loadHats() {
        if (window.Christmas.mountHats) return Promise.resolve();
        pendingScript ??= new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = hatsUrl.href;
            script.onload = () => {
                script.remove();
                resolve();
            };
            script.onerror = () => {
                script.remove();
                reject(new Error('Forum hats script unavailable'));
            };
            document.head.append(script);
        }).finally(() => { pendingScript = undefined; });
        return pendingScript;
    }

    window.Christmas = {
        // Keep the signature called by the existing Discourse theme.
        init(_root, _selectors, attributes, exclusions) {
            stop?.();
            stop = runChristmasSeason({{ . | jsonify }}, async () => {
                await loadHats();
                return () => window.Christmas.mountHats(hatImage.href, attributes, exclusions);
            });
        }
    };
})();
{{- else -}}
window.Christmas = { init() {} };
{{- end }}
