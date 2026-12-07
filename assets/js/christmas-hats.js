(() => {
    function avatarHue(avatar, attributes) {
        let seed = '';
        for (const { type, value, transform } of attributes) {
            if (type === 'attribute' && !avatar.hasAttribute(value)) continue;
            if (type !== 'attribute' && type !== 'text') continue;
            seed = type === 'attribute' ? avatar.getAttribute(value) : avatar.innerText;
            if (transform) seed = transform(seed);
            break;
        }

        seed = (seed || '').trim();
        if (!seed) return 0;
        let hash = 0;
        for (let i = 0; i < seed.length; i++) {
            hash = (Math.imul(hash, 31) + seed.charCodeAt(i)) | 0;
        }
        return ((hash % 2147483647) * 16807 % 2147483647 - 1) / 2147483646;
    }

    window.Christmas.mountHats = function (image, selectors = ['img.avatar'], attributes = [], exclusions = []) {
        const hats = new Map();
        const positionedParents = new Map();
        const included = selectors.join(',');
        const excluded = (exclusions || []).join(',');
        let scheduled = 0;

        function removeHat(avatar) {
            const { hat, parent } = hats.get(avatar);
            hats.delete(avatar);
            hat.remove();
            if (positionedParents.has(parent) && !parent.querySelector(':scope > .jme-christmas-hat')) {
                const { position, priority } = positionedParents.get(parent);
                if (parent.style.position === 'relative') parent.style.setProperty('position', position, priority);
                positionedParents.delete(parent);
            }
        }

        function positionHat(avatar) {
            const parent = avatar.parentElement;
            const bounds = avatar.getBoundingClientRect();
            if (!bounds.width || !bounds.height) {
                if (hats.has(avatar)) removeHat(avatar);
                return;
            }
            if (!hats.has(avatar)) {
                if (getComputedStyle(parent).position === 'static') {
                    positionedParents.set(parent, {
                        position: parent.style.position,
                        priority: parent.style.getPropertyPriority('position')
                    });
                    parent.style.position = 'relative';
                }
                // Discourse styles images inside posts, including decorative img elements.
                const hat = document.createElement('span');
                hat.className = 'jme-christmas-hat';
                hat.setAttribute('aria-hidden', 'true');
                hat.style.cssText = 'position:absolute;pointer-events:none;z-index:2;aspect-ratio:410/285;background:no-repeat center/contain';
                hat.style.backgroundImage = `url(${JSON.stringify(image)})`;
                parent.append(hat);
                hats.set(avatar, { hat, parent });
            }

            const { hat } = hats.get(avatar);
            const parentBounds = parent.getBoundingClientRect();
            const size = Math.min(124, bounds.width * 1.05);
            const x = bounds.left - parentBounds.left - parent.clientLeft + parent.scrollLeft;
            const y = bounds.top - parentBounds.top - parent.clientTop + parent.scrollTop;
            // The center of the brim in hat1.png is at (270, 240) in the 410px-wide artwork.
            // Rest it just below the top of the avatar so the tilted brim overlaps the head.
            hat.style.width = `${size}px`;
            hat.style.left = `${x + bounds.width / 2 - size * (270 / 410)}px`;
            hat.style.top = `${y + bounds.height * 0.17 - size * (240 / 410)}px`;
            hat.style.filter = `hue-rotate(${avatarHue(avatar, attributes)}turn)`;
        }

        function update() {
            scheduled = 0;
            const avatars = new Set(Array.from(included ? document.querySelectorAll(included) : [])
                .filter(avatar => !avatar.classList.contains('jme-christmas-hat') && (!excluded || !avatar.matches(excluded))));
            for (const [avatar, { parent }] of hats) {
                if (!avatars.has(avatar) || avatar.parentElement !== parent) removeHat(avatar);
            }
            for (const avatar of avatars) positionHat(avatar);
        }

        function scheduleUpdate() {
            if (!scheduled) scheduled = requestAnimationFrame(update);
        }

        // Discourse replaces avatars as the user navigates or loads more posts.
        const observer = new MutationObserver(scheduleUpdate);
        const seedAttributes = attributes.filter(rule => rule.type === 'attribute').map(rule => rule.value);
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
            attributeFilter: ['src', 'class', 'id', ...seedAttributes].filter(name => name !== 'style')
        });
        window.addEventListener('resize', scheduleUpdate);
        update();

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', scheduleUpdate);
            cancelAnimationFrame(scheduled);
            for (const avatar of hats.keys()) removeHat(avatar);
        };
    };
})();
