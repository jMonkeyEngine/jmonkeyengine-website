// Backward-compatible entry point for Discourse themes using /js/christmas/Christmas.js.
{{ if in (slice "on" "auto") . -}}
{{- $hats := resources.Get "js/christmas-hats.js" | fingerprint -}}
{{- $published := (resources.Get "js/christmas/hats/hat1.png").Publish -}}
(() => {
    {{ (resources.Get "js/christmas-season.js").Content }}
    const scriptUrl = document.currentScript.src;
    const hatsUrl = new URL({{ $hats.RelPermalink | jsonify }}, scriptUrl);
    let stop;
    let hatsReady;

    function loadScript(url) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = url;
            script.onload = () => {
                script.remove();
                resolve();
            };
            script.onerror = () => {
                script.remove();
                reject(new Error('Could not load ' + url));
            };
            document.head.append(script);
        });
    }

    window.Christmas = {
        // Keep the signature called by the existing Discourse theme.
        init(root, selectors, attributes, exclusions, disableSnow = arguments.length === 0) {
            const base = root ? new URL(root.replace(/\/?$/, '/'), document.baseURI) : new URL('.', scriptUrl);
            // Public poll results add voter avatars inside the poll after it renders.
            const forumExclusions = (exclusions || []).concat('.poll', '.poll *');
            stop?.();
            stop = runChristmasSeason({{ . | jsonify }}, async () => {
                if (!document.body) {
                    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
                }
                hatsReady ??= loadScript(hatsUrl).catch(error => {
                    hatsReady = undefined;
                    throw error;
                });
                const [, snow] = await Promise.all([
                    hatsReady,
                    disableSnow ? null : loadScript(new URL('snow.js', base)).then(() => window.snow)
                ]);
                return () => {
                    const removeHats = window.Christmas.mountHats(new URL('hats/hat1.png', base).href, selectors, attributes, forumExclusions);
                    snow?.start({ stickingRatio: 0.7, wind: 3, flakeCount: 32, maxRadius: 1.9, maxSpeed: 2, minSpeed: 0.4 });
                    return () => {
                        removeHats();
                        if (snow?.destroy) snow.destroy();
                        else snow?.stop();
                    };
                };
            });
        }
    };
})();
{{- else -}}
window.Christmas = { init() {} };
{{- end }}
