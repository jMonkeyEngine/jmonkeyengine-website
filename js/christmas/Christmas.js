// Backward-compatible entry point for Discourse themes using /js/christmas/Christmas.js.
(() => {
    function runChristmasSeason(mode, loadEffects) {
    const automatic = mode === 'auto';
    let unload;
    let loading = false;
    let stopped = false;
    let timer;

    function inSeason(date) {
        return date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6);
    }

    async function update() {
        const now = new Date();
        const active = !automatic || inSeason(now);
        if (automatic) {
            clearTimeout(timer);
            const year = now.getFullYear();
            const change = active
                ? new Date(year + Number(now.getMonth() === 11), 0, 7)
                : new Date(year, 11, 1);
            // Recheck long intervals without exceeding the browser's timer limit.
            timer = setTimeout(update, Math.min(86_400_000, change - now));
        }
        if (!active) {
            unload?.();
            unload = undefined;
            return;
        }
        if (unload || loading) return;

        loading = true;
        try {
            const mount = await loadEffects();
            if (!stopped && (!automatic || inSeason(new Date()))) unload = mount();
        } catch (error) {
            console.error('Christmas effects could not be loaded', error);
        } finally {
            loading = false;
        }
    }

    function checkVisibility() {
        if (!document.hidden) update();
    }

    if (automatic) document.addEventListener('visibilitychange', checkVisibility);
    update();
    return () => {
        stopped = true;
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', checkVisibility);
        unload?.();
    };
}

    const scriptUrl = document.currentScript.src;
    const hatsUrl = new URL("/js/christmas-hats.3a20e8fc215cb190d1fd7551b72738919f039cb4eba8836e56df5993f056b6b6.js", scriptUrl);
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
            stop = runChristmasSeason("auto", async () => {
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
