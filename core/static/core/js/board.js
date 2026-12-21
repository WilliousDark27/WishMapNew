const viewport = document.getElementById("board-viewport");
const stage = document.getElementById("board-stage");
const itemsLayer = document.getElementById("board-items-layer");
const csrfToken = viewport.dataset.csrf;
const mapId = viewport.dataset.mapId;

const BOARD_W = 1200;
const BOARD_H = 720;
const SECTOR_W = 400;
const SECTOR_H = 240;

const SECTORS = Array.from(document.querySelectorAll(".board-sector")).map((el) => el.dataset.sector);

const SECTOR_IDEAS = {
    wealth: "современная светлая вилла с бассейном на закате",
    fame: "выступление на большой красивой сцене в лучах софитов",
    love: "романтический ужин при свечах на террасе с видом на море",
    family: "уютная светлая гостиная с камином и большими окнами",
    me: "утренняя пробежка на рассвете в красивом парке",
    creativity: "светлая творческая мастерская с красками и растениями",
    knowledge: "эстетичный рабочий стол с книгами, ноутбуком и чашкой кофе",
    career: "панорамный современный офис с видом на вечерний город",
    travel: "уютная улочка с видом на море в Италии на закате",
};

let zoom = 1;
let panX = 0;
let panY = 0;
let topZ = 10;
let focusedSectorIndex = null;

function refreshIcons() {
    if (window.lucide) window.lucide.createIcons();
}

function getRadioValue(name) {
    const checked = document.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : "";
}

function setRadioValue(name, val) {
    const target = document.querySelector(`input[name="${name}"][value="${val}"]`);
    if (target) target.checked = true;
}

function applyBackground(bgType, bgValue, bgImageUrl) {
    if (bgType === "image" && bgImageUrl) {
        viewport.style.background = "";
        viewport.style.backgroundImage = `url("${bgImageUrl}")`;
        viewport.style.backgroundSize = "cover";
        viewport.style.backgroundPosition = "center";
    } else {
        viewport.style.background = bgValue || "#FAFAFD";
    }
}

applyBackground(viewport.dataset.bgType, viewport.dataset.bgValue, viewport.dataset.bgImage);

function applyStageTransform() {
    stage.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    document.getElementById("zoom-label").textContent = `${Math.round(zoom * 100)}%`;
}

function fitBoard() {
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;

    if (focusedSectorIndex === null) {
        zoom = Math.min((vw - 16) / BOARD_W, (vh - 16) / BOARD_H);
        zoom = Math.max(0.2, Math.min(1.5, zoom));
        panX = (vw - BOARD_W * zoom) / 2;
        panY = (vh - BOARD_H * zoom) / 2;
    } else {
        const col = focusedSectorIndex % 3;
        const row = Math.floor(focusedSectorIndex / 3);
        zoom = Math.min((vw - 24) / SECTOR_W, (vh - 24) / SECTOR_H);
        zoom = Math.max(0.5, Math.min(2.4, zoom));
        panX = (vw - SECTOR_W * zoom) / 2 - col * SECTOR_W * zoom;
        panY = (vh - SECTOR_H * zoom) / 2 - row * SECTOR_H * zoom;
    }
    applyStageTransform();
}

function setSectorFocus(index) {
    focusedSectorIndex = index === null || index === "" ? null : Number(index);
    document.getElementById("sector-focus-select").value = focusedSectorIndex === null ? "" : String(focusedSectorIndex);

    const activeCode = focusedSectorIndex === null ? null : SECTORS[focusedSectorIndex];
    document.querySelectorAll(".board-item").forEach((el) => {
        el.classList.toggle("board-item--dimmed", Boolean(activeCode && el.dataset.sector !== activeCode));
    });

    fitBoard();
}

document.querySelectorAll(".board-sector__label").forEach((btn) => {
    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = Number(btn.closest(".board-sector").dataset.index);
        setSectorFocus(focusedSectorIndex === idx ? null : idx);
    });
});

document.getElementById("sector-focus-select").addEventListener("change", (e) => {
    setSectorFocus(e.target.value);
});

window.addEventListener("resize", fitBoard);
fitBoard();

document.getElementById("zoom-in").onclick = () => {
    zoom = Math.min(2.5, zoom + 0.15);
    applyStageTransform();
};
document.getElementById("zoom-out").onclick = () => {
    zoom = Math.max(0.2, zoom - 0.15);
    applyStageTransform();
};
document.getElementById("zoom-fit").onclick = () => setSectorFocus(null);

let isPanning = false;
let panStartX = 0;
let panStartY = 0;

viewport.addEventListener("pointerdown", (e) => {
    if (
        e.target.closest(".board-item") ||
        e.target.closest(".board-sector__label") ||
        e.target.closest(".board-floating-controls")
    ) return;
    isPanning = true;
    panStartX = e.clientX - panX;
    panStartY = e.clientY - panY;
});

window.addEventListener("pointermove", (e) => {
    if (!isPanning) return;
    panX = e.clientX - panStartX;
    panY = e.clientY - panStartY;
    applyStageTransform();
});

window.addEventListener("pointerup", () => {
    isPanning = false;
});

viewport.addEventListener("wheel", (e) => {
    e.preventDefault();
    closeContextMenu();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    zoom = Math.min(2.5, Math.max(0.2, zoom + delta));
    applyStageTransform();
}, { passive: false });

function getSectorByPoint(cx, cy) {
    const col = Math.max(0, Math.min(2, Math.floor(cx / SECTOR_W)));
    const row = Math.max(0, Math.min(2, Math.floor(cy / SECTOR_H)));
    return SECTORS[row * 3 + col] || "me";
}

function clearSectorHighlights() {
    document.querySelectorAll(".board-sector--drop-hover").forEach((s) => s.classList.remove("board-sector--drop-hover"));
}

function highlightSectorAtPoint(cx, cy) {
    clearSectorHighlights();
    const code = getSectorByPoint(cx, cy);
    const sectorEl = document.querySelector(`.board-sector[data-sector="${code}"]`);
    if (sectorEl) sectorEl.classList.add("board-sector--drop-hover");
    return code;
}

function applyItemVisuals(el) {
    el.style.left = `${el.dataset.x}px`;
    el.style.top = `${el.dataset.y}px`;
    el.style.width = `${el.dataset.w}px`;
    el.style.height = `${el.dataset.h}px`;
    el.style.zIndex = el.dataset.z;
    el.style.transform = `rotate(${el.dataset.rot}deg)`;
}

function saveItemGeometry(el) {
    fetch(`/items/${el.dataset.id}/update/`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrfToken,
        },
        body: JSON.stringify({
            offset_x: parseFloat(el.dataset.x),
            offset_y: parseFloat(el.dataset.y),
            width: parseFloat(el.dataset.w),
            height: parseFloat(el.dataset.h),
            rotation: parseFloat(el.dataset.rot),
            z_index: parseInt(el.dataset.z, 10),
            sector: el.dataset.sector,
        }),
    });
}

let holdTimer = null;
let holdStartX = 0;
let holdStartY = 0;

function bindItemEvents(el) {
    applyItemVisuals(el);
    topZ = Math.max(topZ, Number(el.dataset.z) || 1);

    const rotHandle = el.querySelector(".board-item__rotate");
    if (rotHandle) {
        rotHandle.addEventListener("pointerdown", (e) => {
            e.stopPropagation();
            closeContextMenu();
            const rect = el.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;

            function onMove(ev) {
                const angle = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI) + 90;
                el.dataset.rot = Math.round(angle);
                el.style.transform = `rotate(${el.dataset.rot}deg)`;
            }

            function onUp() {
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
                saveItemGeometry(el);
            }

            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
        });
    }

    el.addEventListener("dblclick", () => openEditModal(el));

    el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        openContextMenu(el, e.clientX, e.clientY);
    });

    el.addEventListener("pointerdown", (e) => {
        if (e.button === 2 || e.target.closest(".board-item__rotate")) return;
        holdStartX = e.clientX;
        holdStartY = e.clientY;
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => {
            if (navigator.vibrate) navigator.vibrate(25);
            openContextMenu(el, holdStartX, holdStartY);
        }, 500);
    });

    el.addEventListener("pointermove", (e) => {
        if (!holdTimer) return;
        if (Math.hypot(e.clientX - holdStartX, e.clientY - holdStartY) > 8) {
            clearTimeout(holdTimer);
            holdTimer = null;
        }
    });

    ["pointerup", "pointercancel"].forEach((evName) => {
        el.addEventListener(evName, () => {
            clearTimeout(holdTimer);
            holdTimer = null;
        });
    });
}

document.querySelectorAll(".board-item").forEach(bindItemEvents);

interact(".board-item")
    .draggable({
        ignoreFrom: ".board-item__rotate",
        listeners: {
            start(event) {
                clearTimeout(holdTimer);
                closeContextMenu();
                topZ += 1;
                event.target.dataset.z = topZ;
                event.target.style.zIndex = topZ;
            },
            move(event) {
                const el = event.target;
                let x = (parseFloat(el.dataset.x) || 0) + event.dx / zoom;
                let y = (parseFloat(el.dataset.y) || 0) + event.dy / zoom;
                const w = parseFloat(el.dataset.w) || 200;
                const h = parseFloat(el.dataset.h) || 200;

                if (focusedSectorIndex !== null) {
                    const minX = (focusedSectorIndex % 3) * SECTOR_W;
                    const minY = Math.floor(focusedSectorIndex / 3) * SECTOR_H;
                    x = Math.max(minX, Math.min(minX + SECTOR_W - w, x));
                    y = Math.max(minY, Math.min(minY + SECTOR_H - h, y));
                }

                el.dataset.x = x;
                el.dataset.y = y;
                el.style.left = `${x}px`;
                el.style.top = `${y}px`;

                if (focusedSectorIndex === null) {
                    el.dataset.sector = highlightSectorAtPoint(x + w / 2, y + h / 2);
                }
            },
            end(event) {
                clearSectorHighlights();
                saveItemGeometry(event.target);
            },
        },
    })
    .resizable({
        edges: { left: true, right: true, bottom: true, top: true },
        ignoreFrom: ".board-item__rotate",
        listeners: {
            start() {
                clearTimeout(holdTimer);
                closeContextMenu();
            },
            move(event) {
                const el = event.target;
                let x = parseFloat(el.dataset.x) || 0;
                let y = parseFloat(el.dataset.y) || 0;
                let w = parseFloat(el.dataset.w) || 200;
                let h = parseFloat(el.dataset.h) || 200;
                const rot = (parseFloat(el.dataset.rot) || 0) * (Math.PI / 180);
                const cos = Math.cos(rot);
                const sin = Math.sin(rot);

                const dx = event.dx / zoom;
                const dy = event.dy / zoom;
                const ldx = dx * cos + dy * sin;
                const ldy = -dx * sin + dy * cos;

                const edges = event.edges;
                let dw = edges.right ? ldx : (edges.left ? -ldx : 0);
                let dh = edges.bottom ? ldy : (edges.top ? -ldy : 0);

                const isCorner = (edges.left || edges.right) && (edges.top || edges.bottom);
                const ratio = h / w;
                let newW = w + dw;
                let newH = h + dh;

                if (isCorner && el.dataset.type === "image") {
                    if (Math.abs(dw) >= Math.abs(dh / ratio)) {
                        newW = Math.max(80, w + dw);
                        newH = newW * ratio;
                    } else {
                        newH = Math.max(80, h + dh);
                        newW = newH / ratio;
                    }
                    if (newH < 60) {
                        newH = 60;
                        newW = newH / ratio;
                    }
                } else {
                    newW = Math.max(80, newW);
                    newH = Math.max(60, newH);
                }

                dw = newW - w;
                dh = newH - h;

                const shiftLocalX = edges.right ? dw / 2 : (edges.left ? -dw / 2 : 0);
                const shiftLocalY = edges.bottom ? dh / 2 : (edges.top ? -dh / 2 : 0);

                const worldCenterDx = shiftLocalX * cos - shiftLocalY * sin;
                const worldCenterDy = shiftLocalX * sin + shiftLocalY * cos;

                x = x + worldCenterDx - dw / 2;
                y = y + worldCenterDy - dh / 2;

                el.dataset.x = x;
                el.dataset.y = y;
                el.dataset.w = newW;
                el.dataset.h = newH;

                applyItemVisuals(el);
            },
            end(event) {
                saveItemGeometry(event.target);
            },
        },
    });

function buildItemInnerHtml(item) {
    let html = "";
    if (item.is_fulfilled && item.item_type === "image") {
        html += `<span class="board-item__fulfilled-badge"><i class="icon" data-lucide="sparkles"></i> Сбылось</span>`;
    }
    if (item.item_type === "image" && item.image_url) {
        html += `<img class="board-item__img" src="${item.image_url}" alt="">`;
        if (item.caption && item.style_variant === "polaroid") {
            const cap = document.createElement("div");
            cap.className = "board-item__caption";
            cap.textContent = item.caption;
            html += cap.outerHTML;
        }
    } else {
        const q = document.createElement("div");
        q.className = "board-item__quote";
        q.textContent = `«${item.quote_text}»`;
        html += q.outerHTML;
    }
    return html;
}

function createOrUpdateItemDOM(item, existingEl = null) {
    const el = existingEl || document.createElement("div");
    el.className = `board-item board-item--style-${item.style_variant}`;
    if (item.is_fulfilled && item.item_type === "image") el.classList.add("board-item--fulfilled");

    el.dataset.id = item.id;
    el.dataset.type = item.item_type;
    el.dataset.sector = item.sector;
    el.dataset.style = item.style_variant;
    el.dataset.fulfilled = String(item.is_fulfilled);
    el.dataset.caption = item.caption || "";
    el.dataset.quote = item.quote_text || "";
    el.dataset.x = item.offset_x;
    el.dataset.y = item.offset_y;
    el.dataset.w = item.width;
    el.dataset.h = item.height;
    el.dataset.rot = item.rotation;
    el.dataset.z = item.z_index;

    el.innerHTML = `<div class="board-item__rotate" title="Потяните, чтобы повернуть"><i class="icon" data-lucide="rotate-cw"></i></div><div class="board-item__inner">${buildItemInnerHtml(item)}</div>`;

    if (!existingEl) {
        itemsLayer.appendChild(el);
        bindItemEvents(el);
    } else {
        applyItemVisuals(el);
    }
    refreshIcons();
}

const ctxMenu = document.getElementById("item-context-menu");
const boardCtxMenu = document.getElementById("board-context-menu");
const ctxFulfilledBtn = document.getElementById("ctx-fulfilled");
const ctxFulfilledLabel = document.getElementById("ctx-fulfilled-label");
let ctxTargetEl = null;
let boardCtxPoint = { x: 495, y: 250, sector: "me" };

function closeContextMenu() {
    ctxMenu.hidden = true;
    boardCtxMenu.hidden = true;
}

function openContextMenu(el, clientX, clientY) {
    boardCtxMenu.hidden = true;
    ctxTargetEl = el;
    const isImage = el.dataset.type === "image";
    ctxFulfilledBtn.hidden = !isImage;
    if (isImage) {
        const isFulfilled = el.dataset.fulfilled === "true";
        ctxFulfilledLabel.textContent = isFulfilled ? "Снять «Сбылось»" : "Отметить «Сбылось»";
    }

    ctxMenu.hidden = false;
    const menuW = 215;
    const menuH = isImage ? 175 : 135;
    const left = Math.min(clientX, window.innerWidth - menuW - 8);
    const top = Math.min(clientY, window.innerHeight - menuH - 8);
    ctxMenu.style.left = `${Math.max(8, left)}px`;
    ctxMenu.style.top = `${Math.max(8, top)}px`;
}

viewport.addEventListener("contextmenu", (e) => {
    if (
        e.target.closest(".board-item") ||
        e.target.closest(".board-floating-controls") ||
        e.target.closest(".board-sector__label")
    ) return;
    e.preventDefault();
    ctxMenu.hidden = true;

    const rect = viewport.getBoundingClientRect();
    const bx = (e.clientX - rect.left - panX) / zoom;
    const by = (e.clientY - rect.top - panY) / zoom;
    boardCtxPoint = {
        x: Math.max(0, Math.min(BOARD_W - 220, bx - 105)),
        y: Math.max(0, Math.min(BOARD_H - 220, by - 110)),
        sector: getSectorByPoint(bx, by),
    };

    boardCtxMenu.hidden = false;
    const left = Math.min(e.clientX, window.innerWidth - 205);
    const top = Math.min(e.clientY, window.innerHeight - 100);
    boardCtxMenu.style.left = `${Math.max(8, left)}px`;
    boardCtxMenu.style.top = `${Math.max(8, top)}px`;
});

document.getElementById("bctx-add-image").onclick = () => {
    const p = boardCtxPoint;
    closeContextMenu();
    openCreateModal("image", p.x, p.y, p.sector);
};

document.getElementById("bctx-add-quote").onclick = () => {
    const p = boardCtxPoint;
    closeContextMenu();
    openCreateModal("quote", p.x, p.y, p.sector);
};

document.addEventListener("pointerdown", (e) => {
    if (!e.target.closest("#item-context-menu") && !e.target.closest("#board-context-menu")) {
        closeContextMenu();
    }
});

const posterToggleBtn = document.getElementById("poster-toggle-btn");

function setPosterMode(enabled) {
    if (enabled) setSectorFocus(null);
    viewport.classList.toggle("board-viewport--poster", enabled);
    posterToggleBtn.title = enabled ? "Выйти из полного экрана" : "Полный экран";
    posterToggleBtn.setAttribute("aria-label", posterToggleBtn.title);
    posterToggleBtn.innerHTML = `<i class="icon" data-lucide="${enabled ? "minimize-2" : "maximize-2"}"></i>`;
    refreshIcons();
    fitBoard();
}

posterToggleBtn.onclick = () => {
    setPosterMode(!viewport.classList.contains("board-viewport--poster"));
};

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        closeContextMenu();
        if (viewport.classList.contains("board-viewport--poster")) {
            setPosterMode(false);
        }
    }
});

document.getElementById("ctx-edit").onclick = () => {
    if (ctxTargetEl) openEditModal(ctxTargetEl);
    closeContextMenu();
};

document.getElementById("ctx-front").onclick = () => {
    if (!ctxTargetEl) return;
    topZ += 1;
    ctxTargetEl.dataset.z = topZ;
    ctxTargetEl.style.zIndex = topZ;
    saveItemGeometry(ctxTargetEl);
    closeContextMenu();
};

ctxFulfilledBtn.onclick = async () => {
    if (!ctxTargetEl || ctxTargetEl.dataset.type !== "image") return;
    const target = ctxTargetEl;
    const nextVal = target.dataset.fulfilled !== "true";
    closeContextMenu();
    const res = await fetch(`/items/${target.dataset.id}/update/`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrfToken,
        },
        body: JSON.stringify({ is_fulfilled: nextVal }),
    });
    if (res.ok) {
        const data = await res.json();
        createOrUpdateItemDOM(data.item, target);
        window.showToast(nextVal ? "Поздравляем! Мечта сбылась!" : "Отметка снята", "success");
    }
};

document.getElementById("ctx-delete").onclick = async () => {
    if (!ctxTargetEl) return;
    const target = ctxTargetEl;
    closeContextMenu();
    const res = await fetch(`/items/${target.dataset.id}/delete/`, {
        method: "POST",
        headers: { "X-CSRFToken": csrfToken },
    });
    if (res.ok) {
        target.remove();
        window.showToast("Элемент удалён", "info");
    }
};

const itemModal = document.getElementById("item-modal");
const itemForm = document.getElementById("item-modal-form");
const imgSection = document.getElementById("modal-image-section");
const quoteSection = document.getElementById("modal-quote-section");
const tabFile = document.getElementById("tab-src-file");
const tabAi = document.getElementById("tab-src-ai");
const panelFile = document.getElementById("panel-src-file");
const panelAi = document.getElementById("panel-src-ai");
const fileInput = document.getElementById("item-file-input");
const filePreview = document.getElementById("item-file-preview");
const captionWrap = document.getElementById("item-caption-wrap");
const aiImgPrompt = document.getElementById("ai-img-prompt");
const aiImgIdeaBtn = document.getElementById("ai-img-idea-btn");
const aiImgGenBtn = document.getElementById("ai-img-gen-btn");
const aiImgMoreBtn = document.getElementById("ai-img-more-btn");
const aiImgStatus = document.getElementById("ai-img-status");
const aiImgGrid = document.getElementById("ai-img-grid");
const aiQuoteBtn = document.getElementById("ai-quote-btn");
const aiQuoteStatus = document.getElementById("ai-quote-status");

let modalMode = "create";
let modalItemType = "image";
let editingEl = null;
let dropCoords = { x: 495, y: 250 };
let selectedAiImage = "";
let aiStyleIndex = 0;

function updateCaptionVisibility() {
    captionWrap.hidden = getRadioValue("img_style") !== "polaroid";
}

document.querySelectorAll('input[name="img_style"]').forEach((r) => {
    r.addEventListener("change", updateCaptionVisibility);
});

aiImgIdeaBtn.onclick = () => {
    const sector = document.getElementById("item-sector-select").value;
    aiImgPrompt.value = SECTOR_IDEAS[sector] || SECTOR_IDEAS.me;
    aiImgPrompt.focus();
};

function switchSourceTab(src) {
    const isFile = src === "file";
    tabFile.classList.toggle("item-modal__tab--active", isFile);
    tabAi.classList.toggle("item-modal__tab--active", !isFile);
    panelFile.hidden = !isFile;
    panelAi.hidden = isFile;
}

tabFile.onclick = () => switchSourceTab("file");
tabAi.onclick = () => switchSourceTab("ai");

fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (file) {
        selectedAiImage = "";
        filePreview.src = URL.createObjectURL(file);
        filePreview.hidden = false;
    }
});

function resetItemModal() {
    fileInput.value = "";
    filePreview.hidden = true;
    filePreview.src = "";
    aiImgPrompt.value = "";
    aiImgStatus.textContent = "";
    aiImgGrid.innerHTML = "";
    aiImgMoreBtn.hidden = true;
    selectedAiImage = "";
    aiStyleIndex = 0;
    aiQuoteStatus.textContent = "";
    switchSourceTab("file");
}

function openCreateModal(type, x, y, sectorCode) {
    resetItemModal();
    modalMode = "create";
    modalItemType = type;
    editingEl = null;
    dropCoords = { x, y };

    const isImg = type === "image";
    imgSection.hidden = !isImg;
    quoteSection.hidden = isImg;

    document.getElementById("item-modal-title").textContent = isImg ? "Добавить фото" : "Добавить цитату";
    document.getElementById("item-modal-submit").textContent = "Добавить на карту";
    document.getElementById("item-sector-select").value = sectorCode;
    document.getElementById("item-caption-input").value = "";
    setRadioValue("img_style", "polaroid");
    document.getElementById("item-quote-input").value = "";
    setRadioValue("quote_style", "glass");
    updateCaptionVisibility();

    itemModal.showModal();
}

function openEditModal(el) {
    resetItemModal();
    modalMode = "edit";
    modalItemType = el.dataset.type;
    editingEl = el;

    const isImg = modalItemType === "image";
    imgSection.hidden = !isImg;
    quoteSection.hidden = isImg;

    document.getElementById("item-modal-title").textContent = isImg ? "Изменить фото" : "Изменить цитату";
    document.getElementById("item-modal-submit").textContent = "Сохранить";
    document.getElementById("item-sector-select").value = el.dataset.sector;

    if (isImg) {
        setRadioValue("img_style", el.dataset.style || "polaroid");
        document.getElementById("item-caption-input").value = el.dataset.caption || "";
        const imgTag = el.querySelector(".board-item__img");
        if (imgTag && imgTag.src) {
            filePreview.src = imgTag.src;
            filePreview.hidden = false;
        }
        updateCaptionVisibility();
    } else {
        setRadioValue("quote_style", el.dataset.style || "glass");
        document.getElementById("item-quote-input").value = el.dataset.quote || "";
    }

    itemModal.showModal();
}

document.getElementById("item-modal-close").onclick = () => itemModal.close();
document.getElementById("item-modal-cancel").onclick = () => itemModal.close();

let draggedNewType = null;

document.querySelectorAll(".palette-btn").forEach((btn) => {
    btn.addEventListener("dragstart", () => {
        draggedNewType = btn.dataset.newType;
    });

    btn.addEventListener("click", () => {
        const type = btn.dataset.newType;
        const idx = focusedSectorIndex !== null ? focusedSectorIndex : 4;
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const w = type === "image" ? 210 : 230;
        const h = type === "image" ? 220 : 120;
        const x = col * SECTOR_W + (SECTOR_W - w) / 2;
        const y = row * SECTOR_H + (SECTOR_H - h) / 2;
        openCreateModal(type, x, y, SECTORS[idx]);
    });
});

viewport.addEventListener("dragover", (e) => {
    if (!draggedNewType) return;
    e.preventDefault();
    const rect = viewport.getBoundingClientRect();
    const bx = (e.clientX - rect.left - panX) / zoom;
    const by = (e.clientY - rect.top - panY) / zoom;
    highlightSectorAtPoint(bx, by);
});

viewport.addEventListener("dragleave", () => {
    clearSectorHighlights();
});

viewport.addEventListener("drop", (e) => {
    if (!draggedNewType) return;
    e.preventDefault();
    clearSectorHighlights();

    const rect = viewport.getBoundingClientRect();
    const bx = (e.clientX - rect.left - panX) / zoom;
    const by = (e.clientY - rect.top - panY) / zoom;
    const type = draggedNewType;
    draggedNewType = null;

    const w = type === "image" ? 210 : 230;
    const h = type === "image" ? 220 : 120;
    const x = Math.max(0, Math.min(BOARD_W - w, bx - w / 2));
    const y = Math.max(0, Math.min(BOARD_H - h, by - h / 2));
    const sectorCode = getSectorByPoint(bx, by);

    openCreateModal(type, x, y, sectorCode);
});

function appendAiThumb(dataUrl) {
    const img = document.createElement("img");
    img.src = dataUrl;
    img.className = "item-modal__ai-thumb";
    img.onclick = () => {
        document.querySelectorAll(".item-modal__ai-thumb").forEach((t) => t.classList.remove("item-modal__ai-thumb--selected"));
        img.classList.add("item-modal__ai-thumb--selected");
        selectedAiImage = dataUrl;
        fileInput.value = "";
        aiImgStatus.textContent = "Изображение выбрано!";
    };
    aiImgGrid.appendChild(img);
}

async function fetchAiImage(prompt, styleIdx) {
    const res = await fetch("/ai/generate-image/", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrfToken,
        },
        body: JSON.stringify({ prompt, style_index: styleIdx }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Ошибка генерации");
    return data.image;
}

aiImgGenBtn.onclick = async () => {
    const prompt = aiImgPrompt.value.trim();
    if (!prompt) {
        aiImgStatus.textContent = "Введите описание картинки.";
        return;
    }

    aiImgGenBtn.disabled = true;
    aiImgMoreBtn.disabled = true;
    aiImgMoreBtn.hidden = true;
    aiImgGrid.innerHTML = "";
    selectedAiImage = "";
    aiStyleIndex = 0;

    try {
        aiImgStatus.textContent = "Рисуем вариант 1 из 2 (~25 сек)...";
        const img1 = await fetchAiImage(prompt, 0);
        appendAiThumb(img1);

        aiImgStatus.textContent = "Вариант 1 готов! Рисуем вариант 2 (~25 сек)...";
        const img2 = await fetchAiImage(prompt, 1);
        appendAiThumb(img2);

        aiStyleIndex = 2;
        aiImgMoreBtn.hidden = false;
        aiImgStatus.textContent = "Нажмите на понравившуюся картинку:";
    } catch (err) {
        aiImgStatus.textContent = err.message || "Ошибка сети";
    } finally {
        aiImgGenBtn.disabled = false;
        aiImgMoreBtn.disabled = false;
    }
};

aiImgMoreBtn.onclick = async () => {
    const prompt = aiImgPrompt.value.trim();
    if (!prompt) return;

    aiImgGenBtn.disabled = true;
    aiImgMoreBtn.disabled = true;
    aiImgStatus.textContent = "Рисуем ещё вариант...";

    try {
        const img = await fetchAiImage(prompt, aiStyleIndex);
        appendAiThumb(img);
        aiStyleIndex += 1;
        aiImgStatus.textContent = "Нажмите на понравившуюся картинку:";
    } catch (err) {
        aiImgStatus.textContent = err.message || "Ошибка сети";
    } finally {
        aiImgGenBtn.disabled = false;
        aiImgMoreBtn.disabled = false;
    }
};

aiQuoteBtn.onclick = async () => {
    const sector = document.getElementById("item-sector-select").value;
    const hint = document.getElementById("item-quote-input").value.trim();
    aiQuoteBtn.disabled = true;
    aiQuoteStatus.textContent = "Подбираем цитату...";

    try {
        const res = await fetch("/ai/generate-quote/", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-CSRFToken": csrfToken,
            },
            body: JSON.stringify({ sector, hint }),
        });
        const data = await res.json();
        if (!res.ok) {
            aiQuoteStatus.textContent = data.error || "Ошибка ИИ";
            return;
        }
        document.getElementById("item-quote-input").value = data.quote;
        aiQuoteStatus.textContent = "";
    } catch {
        aiQuoteStatus.textContent = "Ошибка сети";
    } finally {
        aiQuoteBtn.disabled = false;
    }
};

itemForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById("item-modal-submit");
    submitBtn.disabled = true;

    const fd = new FormData();
    fd.append("item_type", modalItemType);
    fd.append("sector", document.getElementById("item-sector-select").value);

    if (modalItemType === "image") {
        fd.append("style_variant", getRadioValue("img_style"));
        fd.append("caption", document.getElementById("item-caption-input").value);
        if (fileInput.files[0]) {
            fd.append("image", fileInput.files[0]);
        } else if (selectedAiImage) {
            fd.append("ai_image_data", selectedAiImage);
        }
    } else {
        fd.append("style_variant", getRadioValue("quote_style"));
        fd.append("quote_text", document.getElementById("item-quote-input").value);
    }

    if (modalMode === "create") {
        fd.append("offset_x", dropCoords.x);
        fd.append("offset_y", dropCoords.y);
    }

    const url = modalMode === "create"
        ? `/maps/${mapId}/items/create/`
        : `/items/${editingEl.dataset.id}/update/`;

    try {
        const res = await fetch(url, {
            method: "POST",
            headers: { "X-CSRFToken": csrfToken },
            body: fd,
        });
        const data = await res.json();
        if (!res.ok) {
            window.showToast(data.error || "Ошибка сохранения", "error");
            return;
        }
        createOrUpdateItemDOM(data.item, modalMode === "edit" ? editingEl : null);
        itemModal.close();
        window.showToast(modalMode === "create" ? "Добавлено на карту" : "Обновлено", "success");
    } catch (err) {
        console.error(err);
        window.showToast("Ошибка при сохранении", "error");
    } finally {
        submitBtn.disabled = false;
    }
});

const bgForm = document.getElementById("bg-form");
const bgTypeRadios = document.querySelectorAll('input[name="background_type"]');
const bgValue = document.getElementById("bg-value");
const bgColor1 = document.getElementById("bg-color-1");
const bgColor2 = document.getElementById("bg-color-2");
const bgColorsWrap = document.getElementById("bg-colors-wrap");
const bgImageWrap = document.getElementById("bg-image-wrap");
const bgImageInput = document.getElementById("bg-image");
const bgPresets = document.getElementById("bg-presets");

function syncBgInputsFromValue() {
    const matches = bgValue.value.match(/#[0-9a-fA-F]{6}/g);
    if (matches && matches[0]) bgColor1.value = matches[0];
    if (matches && matches[1]) bgColor2.value = matches[1];
}

function updateBgPickerUI() {
    const type = getRadioValue("background_type") || "color";
    bgColorsWrap.hidden = type === "image";
    bgPresets.hidden = type === "image";
    bgColor2.hidden = type !== "gradient";
    bgImageWrap.hidden = type !== "image";

    if (type === "color") {
        bgValue.value = bgColor1.value;
    } else if (type === "gradient") {
        bgValue.value = `linear-gradient(135deg, ${bgColor1.value} 0%, ${bgColor2.value} 100%)`;
    }
}

syncBgInputsFromValue();
updateBgPickerUI();

bgTypeRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
        updateBgPickerUI();
        if (getRadioValue("background_type") !== "image") {
            bgImageInput.value = "";
            viewport.style.background = bgValue.value;
        }
    });
});

[bgColor1, bgColor2].forEach((input) => {
    input.addEventListener("input", () => {
        updateBgPickerUI();
        viewport.style.background = bgValue.value;
    });
});

document.querySelectorAll(".bg-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
        setRadioValue("background_type", btn.dataset.type);
        bgValue.value = btn.dataset.val;
        bgImageInput.value = "";
        syncBgInputsFromValue();
        updateBgPickerUI();
        bgForm.requestSubmit();
    });
});

bgForm.onsubmit = async (e) => {
    e.preventDefault();
    updateBgPickerUI();
    const formData = new FormData(e.target);

    const res = await fetch(`/maps/${mapId}/background/`, {
        method: "POST",
        headers: { "X-CSRFToken": csrfToken },
        body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
        window.showToast(data.error || "Ошибка обновления фона", "error");
        return;
    }
    applyBackground(data.background_type, data.background_value, data.background_image_url);
    bgImageInput.value = "";
    document.getElementById("bg-details").open = false;
    window.showToast("Фон карты обновлён", "success");
};

function cropImageCoverToCanvas(imgEl, boxW, boxH) {
    if (!imgEl.naturalWidth || !imgEl.naturalHeight || !boxW || !boxH) return null;
    const scale = 2;
    const c = document.createElement("canvas");
    c.width = Math.round(boxW * scale);
    c.height = Math.round(boxH * scale);
    c.style.width = `${boxW}px`;
    c.style.height = `${boxH}px`;
    c.style.display = "block";
    c.style.flex = "none";
    c.style.borderRadius = getComputedStyle(imgEl).borderRadius;

    const ctx = c.getContext("2d");
    const natRatio = imgEl.naturalWidth / imgEl.naturalHeight;
    const boxRatio = boxW / boxH;
    let sx = 0, sy = 0, sw = imgEl.naturalWidth, sh = imgEl.naturalHeight;

    if (natRatio > boxRatio) {
        sw = imgEl.naturalHeight * boxRatio;
        sx = (imgEl.naturalWidth - sw) / 2;
    } else {
        sh = imgEl.naturalWidth / boxRatio;
        sy = (imgEl.naturalHeight - sh) / 2;
    }
    ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
}

document.getElementById("download-png-btn").onclick = async () => {
    if (typeof html2canvas === "undefined") {
        window.showToast("Библиотека экспорта не загружена", "error");
        return;
    }
    window.showToast("Готовим картинку в HD...", "info");

    const exportHost = document.createElement("div");
    exportHost.style.position = "fixed";
    exportHost.style.left = "-9999px";
    exportHost.style.top = "0";
    exportHost.style.width = `${BOARD_W}px`;
    exportHost.style.height = `${BOARD_H}px`;
    exportHost.style.overflow = "hidden";
    exportHost.style.background = viewport.style.background || "#FAFAFD";
    if (viewport.style.backgroundImage) {
        exportHost.style.backgroundImage = viewport.style.backgroundImage;
        exportHost.style.backgroundSize = "cover";
        exportHost.style.backgroundPosition = "center";
    }

    const cloneStage = stage.cloneNode(true);
    cloneStage.style.transform = "none";
    cloneStage.querySelectorAll(".board-item__rotate").forEach((r) => r.remove());
    cloneStage.querySelectorAll(".board-item").forEach((el) => el.classList.remove("board-item--dimmed"));

    const origImgs = Array.from(stage.querySelectorAll(".board-item__img"));
    const cloneImgs = Array.from(cloneStage.querySelectorAll(".board-item__img"));
    origImgs.forEach((origImg, idx) => {
        const cloneImg = cloneImgs[idx];
        if (!cloneImg) return;
        const croppedCanvas = cropImageCoverToCanvas(origImg, origImg.offsetWidth, origImg.offsetHeight);
        if (croppedCanvas) cloneImg.replaceWith(croppedCanvas);
    });

    exportHost.appendChild(cloneStage);
    document.body.appendChild(exportHost);

    try {
        const canvas = await html2canvas(exportHost, { scale: 2, useCORS: true });
        const link = document.createElement("a");
        link.download = `${viewport.dataset.mapTitle || "WishMap"}_${viewport.dataset.mapYear || ""}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
        window.showToast("Карта сохранена в PNG!", "success");
    } catch {
        window.showToast("Не удалось экспортировать карту", "error");
    } finally {
        exportHost.remove();
    }
};