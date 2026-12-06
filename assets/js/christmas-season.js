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
