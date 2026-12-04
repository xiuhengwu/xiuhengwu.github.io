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
    <button id="close-dialog">Verstanden</button>
    `;
    document.body.appendChild(dialog);

    helpTrigger.addEventListener("click", () => {
        isDialogOpen = true;
        dialog.classList.add("active");
    });

    document.getElementById("close-dialog").addEventListener("click", () => {
        isDialogOpen = false;
        dialog.classList.remove("active");
    });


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
        isOverviewActive = false;
        overviewPanel.classList.remove("active");
        jumpToVideo(scenes[overviewSelectedIndex].startIndex, false);
    }


    // 4. Tastatursteuerung
    document.addEventListener("keydown", (e) => {
        if (isDialogOpen) {
            if (e.key === "Escape" || e.key.toLowerCase() === "h") {
                isDialogOpen = false;
                dialog.classList.remove("active");
            }
            return;
        }

        if (e.key.toLowerCase() === "h") {
            isDialogOpen = true;
            dialog.classList.add("active");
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
            isOverviewActive = false;
            overviewPanel.classList.remove("active");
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
            isOverviewActive = true;
            const currentSceneIdx = getSceneIndexFromVideoIndex(currentIndex);

            overviewCards.forEach(card => card.classList.remove("selected"));

            overviewSelectedIndex = currentSceneIdx;
            overviewCards[overviewSelectedIndex].classList.add("selected");
            overviewCards[overviewSelectedIndex].scrollIntoView({ block: "center" });

            overviewPanel.classList.add("active");
            videoElements[currentIndex].pause();
            return;
        }

        if (e.key.toLowerCase() === "d") {
            const currentSceneIdx = getSceneIndexFromVideoIndex(currentIndex);
            if (currentSceneIdx < scenes.length - 1) {
                jumpToVideo(scenes[currentSceneIdx + 1].startIndex, false);
            }
            return;
        }

        if (e.key.toLowerCase() === "a") {
            const currentSceneIdx = getSceneIndexFromVideoIndex(currentIndex);
            if (currentSceneIdx > 0) {
                jumpToVideo(scenes[currentSceneIdx - 1].startIndex, false);
            }
            return;
        }

        if (e.key === "ArrowRight" || e.code === "Space" || e.key === "PageDown" || e.key === "ArrowDown") {
            e.preventDefault();
            if (needsManualPlay) {
                videoElements[currentIndex].play().catch(err => console.log(err));
                needsManualPlay = false;
                return;
            }
            nextSlide();
        } else if (e.key === "ArrowLeft" || e.key === "PageUp" || e.key === "ArrowUp") {
            e.preventDefault();
            prevSlide();
        }
    }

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
