document.addEventListener("DOMContentLoaded", () => {
    const container = document.getElementById("presentation-container");
    const videoElements = [];
    let currentIndex = 0;

    // Status-Variablen
    let showLastFrameState = false;
    let needsManualPlay = true;
    let isOverviewActive = false;
    let overviewSelectedIndex = 0;
    let isDialogOpen = false;

    let transitionTimeoutId = null;
    let pendingCleanupFn = null;

    const scenes = [];

    function getSceneBase(src) {
        if (!src) return "";
        const filename = src.split('/').pop();
        return filename.replace(/\d+\.[^.]+$/, '');
    }

    // 1. Initialisierung & Szenen-Analyse
    config.videos.forEach((src, index) => {
        const video = document.createElement("video");
        video.preload = "auto";
        video.muted = false;
        video.playsInline = true;
        video.setAttribute("playsinline", "");
        video.setAttribute("webkit-playsinline", "");
        video.classList.add("slide-video");

        if (index === 0) {
            video.classList.add("active");
            video.style.display = "block";
        } else {
            video.style.display = "none";
        }

        container.appendChild(video);
        videoElements.push(video);

        const baseName = getSceneBase(src);
        if (scenes.length === 0 || scenes[scenes.length - 1].name !== baseName) {
            scenes.push({ name: baseName, startIndex: index, endIndex: index });
        } else {
            scenes[scenes.length - 1].endIndex = index;
        }
    });

    // 2. GUI Elemente dynamisch aufbauen
    const overviewPanel = document.createElement("div");
    overviewPanel.id = "overview-panel";

    const closeOverviewBtn = document.createElement("button");
    closeOverviewBtn.id = "close-overview";
    closeOverviewBtn.type = "button";
    closeOverviewBtn.setAttribute("aria-label", "Übersicht schließen");
    closeOverviewBtn.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" aria-hidden="true"><line x1="5" y1="5" x2="19" y2="19"/><line x1="19" y1="5" x2="5" y2="19"/></svg>`;
    closeOverviewBtn.addEventListener("click", () => closeOverview());
    overviewPanel.appendChild(closeOverviewBtn);

    document.body.appendChild(overviewPanel);

    scenes.forEach((scene, index) => {
        const card = document.createElement("div");
        card.classList.add("scene-card");
        if (index === 0) card.classList.add("selected");
        card.dataset.sceneIndex = index;

        card.addEventListener("click", () => {
            overviewSelectedIndex = index;
            confirmOverviewSelection();
        });

        const title = document.createElement("h2");
        title.innerText = `/ ${scene.name} /`;
        card.appendChild(title);

        const thumbVideo = document.createElement("video");
        thumbVideo.src = config.videos[scene.startIndex];
        thumbVideo.preload = "metadata";
        thumbVideo.muted = true;
        thumbVideo.playsInline = true;
        thumbVideo.setAttribute("playsinline", "");

        thumbVideo.addEventListener("loadedmetadata", () => {
            thumbVideo.currentTime = Math.max(0, thumbVideo.duration - 0.1);
        });

        card.appendChild(thumbVideo);
        overviewPanel.appendChild(card);
    });

    const overviewCards = document.querySelectorAll(".scene-card");

    // Cheatsheet DOM Elemente
    const helpTrigger = document.createElement("div");
    helpTrigger.id = "help-trigger";

    const helpBtn = document.createElement("div");
    helpBtn.id = "help-btn";
    helpBtn.innerText = "?";
    helpTrigger.appendChild(helpBtn);
    document.body.appendChild(helpTrigger);

    const dialog = document.createElement("div");
    dialog.id = "cheatsheet-dialog";

    dialog.innerHTML = `
    <h2>Steuerung</h2>
    <div class="shortcut-row"><span class="shortcut-keys"><kbd>Space</kbd>/<kbd>→</kbd></span><span>Nächste Folie</span></div>
    <div class="shortcut-row"><span class="shortcut-keys"><kbd>←</kbd></span><span>Vorherige Folie</span></div>
    <div class="shortcut-row"><span class="shortcut-keys"><kbd>D</kbd></span><span>Nächste Szene</span></div>
    <div class="shortcut-row"><span class="shortcut-keys"><kbd>A</kbd></span><span>Vorherige Szene</span></div>
    <div class="shortcut-row"><span class="shortcut-keys"><kbd>O</kbd>/<kbd>Tab</kbd></span><span>Übersicht</span></div>
    <div class="shortcut-row"><span class="shortcut-keys"><kbd>F</kbd></span><span>Vollbild umschalten</span></div>
    <div class="shortcut-row"><span class="shortcut-keys"><kbd>H</kbd></span><span>Hilfe</span></div>
    <div class="shortcut-row"><span class="shortcut-keys"><kbd>Tippen</kbd> / <kbd>Wischen</kbd></span><span>Rechts/Links: Weiter/Zurück</span></div>
    <button id="close-dialog">Verstanden</button>
    `;
    document.body.appendChild(dialog);

    function openDialog() {
        isDialogOpen = true;
        dialog.classList.add("active");
    }

    function closeDialog() {
        isDialogOpen = false;
        dialog.classList.remove("active");
    }

    helpTrigger.addEventListener("click", openDialog);

    document.getElementById("close-dialog").addEventListener("click", closeDialog);

    // Touch-Steuerleiste für Mobilgeräte
    const touchControls = document.createElement("div");
    touchControls.id = "touch-controls";

    const touchButtons = [
        {
            icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><rect x="4" y="5" width="2.5" height="14"/><polygon points="19,5 9,12 19,19"/></svg>`,
            title: "Vorherige Szene",
            action: () => prevScene()
        },
        {
            icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><polygon points="16,5 6,12 16,19"/></svg>`,
            title: "Vorherige Folie",
            action: () => prevSlide()
        },
        {
            icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><rect x="3" y="4" width="8" height="7"/><rect x="13" y="4" width="8" height="7"/><rect x="3" y="13" width="8" height="7"/><rect x="13" y="13" width="8" height="7"/></svg>`,
            title: "Übersicht",
            action: () => openOverview()
        },
        {
            icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><polygon points="8,5 18,12 8,19"/></svg>`,
            title: "Nächste Folie",
            action: () => advancePresentation()
        },
        {
            icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><polygon points="5,5 15,12 5,19"/><rect x="17.5" y="5" width="2.5" height="14"/></svg>`,
            title: "Nächste Szene",
            action: () => nextScene()
        }
    ];

    if (document.documentElement.requestFullscreen) {
        touchButtons.push({
            icon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" aria-hidden="true"><polyline points="4 9 4 4 9 4"/><polyline points="15 4 20 4 20 9"/><polyline points="20 15 20 20 15 20"/><polyline points="9 20 4 20 4 15"/></svg>`,
            title: "Vollbild",
            action: () => toggleFullscreen()
        });
    }

    touchButtons.forEach(({ icon, title, action }) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "touch-btn";
        btn.setAttribute("aria-label", title);
        btn.title = title;
        btn.innerHTML = icon;
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            if (isDialogOpen || isOverviewActive) return;
            action();
        });
        touchControls.appendChild(btn);
    });

    document.body.appendChild(touchControls);


    // 3. Buffer Management
    function updateVideoBuffer(activeIndex) {
        videoElements.forEach((video, index) => {
            if (index >= activeIndex - 1 && index <= activeIndex + 1) {
                if (!video.getAttribute("src")) {
                    video.setAttribute("src", config.videos[index]);
                    video.load();
                    if (index === 0) video.loop = true;
                }
            } else {
                if (video.hasAttribute("src")) {
                    video.pause();
                    video.removeAttribute("src");
                    video.load();
                }
            }
        });
    }

    function executePendingCleanup() {
        if (typeof pendingCleanupFn === "function") {
            clearTimeout(transitionTimeoutId);
            pendingCleanupFn();
        }
    }

    function setVideoToEnd(video) {
        const jumpToEnd = () => {
            video.currentTime = Math.max(0, video.duration - 0.05);
            video.pause();
        };
        if (video.readyState >= 1) {
            jumpToEnd();
        } else {
            video.addEventListener('loadedmetadata', jumpToEnd, { once: true });
        }
    }

    function jumpToVideo(targetIndex, pauseAtStart) {
        if (targetIndex === currentIndex) return;
        executePendingCleanup();
        showLastFrameState = false;

        const currentVideo = videoElements[currentIndex];
        currentIndex = targetIndex;
        updateVideoBuffer(currentIndex);
        const nextVideo = videoElements[currentIndex];

        currentVideo.classList.add("no-transition");
        nextVideo.classList.add("no-transition");

        currentVideo.classList.remove("active");
        currentVideo.pause();
        currentVideo.currentTime = 0;
        currentVideo.style.display = "none";

        nextVideo.currentTime = 0;
        nextVideo.style.display = "block";
        void nextVideo.offsetWidth;

        nextVideo.classList.add("active");

        if (pauseAtStart) {
            needsManualPlay = true;
        } else {
            needsManualPlay = false;
            nextVideo.play().catch(err => console.log(err));
        }
    }

    function getSceneIndexFromVideoIndex(vIndex) {
        return scenes.findIndex(s => vIndex >= s.startIndex && vIndex <= s.endIndex);
    }

    function confirmOverviewSelection() {
        closeOverview();
        jumpToVideo(scenes[overviewSelectedIndex].startIndex, false);
    }

    function openOverview() {
        isOverviewActive = true;
        const currentSceneIdx = getSceneIndexFromVideoIndex(currentIndex);

        overviewCards.forEach(card => card.classList.remove("selected"));

        overviewSelectedIndex = currentSceneIdx;
        overviewCards[overviewSelectedIndex].classList.add("selected");
        overviewCards[overviewSelectedIndex].scrollIntoView({ block: "center" });

        overviewPanel.classList.add("active");
        videoElements[currentIndex].pause();
    }

    function closeOverview() {
        isOverviewActive = false;
        overviewPanel.classList.remove("active");
    }

    function advancePresentation() {
        if (needsManualPlay) {
            videoElements[currentIndex].play().catch(err => console.log(err));
            needsManualPlay = false;
            return;
        }
        nextSlide();
    }

    function nextScene() {
        const currentSceneIdx = getSceneIndexFromVideoIndex(currentIndex);
        if (currentSceneIdx < scenes.length - 1) {
            jumpToVideo(scenes[currentSceneIdx + 1].startIndex, false);
        }
    }

    function prevScene() {
        const currentSceneIdx = getSceneIndexFromVideoIndex(currentIndex);
        if (currentSceneIdx > 0) {
            jumpToVideo(scenes[currentSceneIdx - 1].startIndex, false);
        }
    }


    // 4. Tastatursteuerung
    document.addEventListener("keydown", (e) => {
        if (isDialogOpen) {
            if (e.key === "Escape" || e.key.toLowerCase() === "h") {
                closeDialog();
            }
            return;
        }

        if (e.key.toLowerCase() === "h") {
            openDialog();
            return;
        }

        if (e.key.toLowerCase() === 'f') {
            toggleFullscreen();
            return;
        }

        if (e.key === "Tab") e.preventDefault();

        if (isOverviewActive) {
            handleOverviewKeys(e);
        } else {
            handlePresentationKeys(e);
        }
    });

    function handleOverviewKeys(e) {
        if (e.key === "Escape") {
            closeOverview();
            return;
        }

        const oldIndex = overviewSelectedIndex;

        if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === "ArrowDown") {
            overviewSelectedIndex = Math.min(scenes.length - 1, overviewSelectedIndex + 1);
        } else if (e.key === "ArrowLeft" || e.key === "PageUp" || e.key === "ArrowUp") {
            overviewSelectedIndex = Math.max(0, overviewSelectedIndex - 1);
        }

        if (e.key === "Enter" || e.code === "Space" || e.key === "Tab" || e.key.toLowerCase() === "o") {
            confirmOverviewSelection();
            return;
        }

        if (oldIndex !== overviewSelectedIndex) {
            overviewCards[oldIndex].classList.remove("selected");
            overviewCards[overviewSelectedIndex].classList.add("selected");
            overviewCards[overviewSelectedIndex].scrollIntoView({ behavior: "smooth", block: "center" });
        }
    }

    function handlePresentationKeys(e) {
        if (e.key.toLowerCase() === "o" || e.key === "Tab") {
            openOverview();
            return;
        }

        if (e.key.toLowerCase() === "d") {
            nextScene();
            return;
        }

        if (e.key.toLowerCase() === "a") {
            prevScene();
            return;
        }

        if (e.key === "ArrowRight" || e.code === "Space" || e.key === "PageDown" || e.key === "ArrowDown") {
            e.preventDefault();
            advancePresentation();
        } else if (e.key === "ArrowLeft" || e.key === "PageUp" || e.key === "ArrowUp") {
            e.preventDefault();
            prevSlide();
        }
    }

    // 5. Touch-Steuerung (Tippen & Wischen)
    document.addEventListener("touchstart", () => {
        document.body.classList.add("touch-mode");
    }, { once: true, passive: true });

    let touchStartX = null;
    let touchStartY = null;
    let touchStartTime = 0;

    container.addEventListener("touchstart", (e) => {
        if (isDialogOpen || isOverviewActive || e.touches.length !== 1) {
            touchStartX = null;
            return;
        }
        const touch = e.touches[0];
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        touchStartTime = Date.now();
    }, { passive: true });

    container.addEventListener("touchmove", (e) => {
        if (e.touches.length !== 1) {
            touchStartX = null;
        }
    }, { passive: true });

    container.addEventListener("touchend", (e) => {
        if (touchStartX === null || isDialogOpen || isOverviewActive || e.changedTouches.length === 0) {
            touchStartX = null;
            return;
        }

        const touch = e.changedTouches[0];
        const dx = touch.clientX - touchStartX;
        const dy = touch.clientY - touchStartY;
        const dt = Date.now() - touchStartTime;
        const touchEndX = touch.clientX;
        touchStartX = null;

        const SWIPE_THRESHOLD = 45;
        const TAP_MAX_MOVE = 12;
        const TAP_MAX_DURATION = 350;

        let handled = false;

        if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy) * 1.2) {
            if (dx < 0) {
                advancePresentation();
            } else {
                prevSlide();
            }
            handled = true;
        } else if (Math.hypot(dx, dy) < TAP_MAX_MOVE && dt < TAP_MAX_DURATION) {
            if (needsManualPlay || touchEndX >= window.innerWidth * 0.3) {
                advancePresentation();
            } else {
                prevSlide();
            }
            handled = true;
        }

        if (handled && e.cancelable) {
            e.preventDefault();
        }
    }, { passive: false });

    container.addEventListener("touchcancel", () => {
        touchStartX = null;
    }, { passive: true });

    // --- Standard Navigation ---
    function nextSlide() {
        if (currentIndex >= videoElements.length - 1) return;
        executePendingCleanup();
        showLastFrameState = false;

        const currentVideo = videoElements[currentIndex];
        currentIndex++;
        updateVideoBuffer(currentIndex);
        const nextVideo = videoElements[currentIndex];

        const isLastSlide = currentIndex === videoElements.length - 1;
        const currentSrc = currentVideo.getAttribute("src");
        const nextSrc = nextVideo.getAttribute("src") || config.videos[currentIndex];
        const isSameScene = getSceneBase(currentSrc) === getSceneBase(nextSrc);

        nextVideo.currentTime = 0;
        nextVideo.style.display = "block";
        void nextVideo.offsetWidth;

        if (isLastSlide || isSameScene) {
            currentVideo.classList.add("no-transition");
            nextVideo.classList.add("no-transition");
            currentVideo.classList.remove("active");
            currentVideo.pause();
            currentVideo.currentTime = 0;
            currentVideo.style.display = "none";

            nextVideo.classList.add("active");
            nextVideo.play().catch(err => console.log(err));
        } else {
            currentVideo.classList.remove("no-transition");
            nextVideo.classList.remove("no-transition");

            nextVideo.style.transitionDuration = `${config.transitionDuration}ms`;
            nextVideo.classList.add("active", "top-layer");
            nextVideo.play().catch(err => console.log(err));

            pendingCleanupFn = () => {
                currentVideo.classList.remove("active");
                currentVideo.pause();
                currentVideo.currentTime = 0;
                currentVideo.style.display = "none";
                nextVideo.classList.remove("top-layer");
                pendingCleanupFn = null;
            };
            transitionTimeoutId = setTimeout(pendingCleanupFn, config.transitionDuration);
        }
    }

    function prevSlide() {
        executePendingCleanup();
        if (showLastFrameState) {
            const currentVideo = videoElements[currentIndex];
            currentVideo.currentTime = 0;
            currentVideo.play().catch(err => console.log(err));
            showLastFrameState = false;
        } else {
            if (currentIndex > 0) {
                const currentVideo = videoElements[currentIndex];
                currentIndex--;
                updateVideoBuffer(currentIndex);
                const prevVideo = videoElements[currentIndex];

                currentVideo.classList.add("no-transition");
                prevVideo.classList.add("no-transition");
                setVideoToEnd(prevVideo);

                prevVideo.style.display = "block";
                void prevVideo.offsetWidth;
                currentVideo.classList.remove("active");
                currentVideo.pause();
                currentVideo.currentTime = 0;
                currentVideo.style.display = "none";

                prevVideo.classList.add("active");
                showLastFrameState = true;

            } else if (currentIndex === 0 && !showLastFrameState) {
                const currentVideo = videoElements[currentIndex];
                setVideoToEnd(currentVideo);
                showLastFrameState = true;
                needsManualPlay = true;
            }
        }
    }

    function toggleFullscreen() {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
        } else {
            if (document.exitFullscreen) document.exitFullscreen();
        }
    }

    // Neu: Event-Listener um Vollbild-Status zu überwachen und CSS-Klasse zu toggeln
    document.addEventListener("fullscreenchange", () => {
        if (document.fullscreenElement) {
            document.body.classList.add("fullscreen-mode");
        } else {
            document.body.classList.remove("fullscreen-mode");
        }
    });

    updateVideoBuffer(0);
});
