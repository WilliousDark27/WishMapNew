const navToggle = document.getElementById("nav-toggle");
const siteNav = document.getElementById("site-nav");

if (navToggle && siteNav) {
    navToggle.addEventListener("click", () => {
        const isOpen = siteNav.classList.toggle("site-nav--open");
        navToggle.setAttribute("aria-expanded", String(isOpen));
    });
}

window.showToast = function (text, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container || !text) return;

    const toast = document.createElement("div");
    toast.className = `toast toast--${type}`;
    toast.textContent = text;
    container.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.add("toast--visible");
    });

    setTimeout(() => {
        toast.classList.remove("toast--visible");
        setTimeout(() => toast.remove(), 250);
    }, 4000);
};

document.querySelectorAll("#toast-container .toast").forEach((toast) => {
    requestAnimationFrame(() => {
        toast.classList.add("toast--visible");
    });
    setTimeout(() => {
        toast.classList.remove("toast--visible");
        setTimeout(() => toast.remove(), 250);
    }, 4000);
});

document.querySelectorAll(".progress-track__fill[data-progress]").forEach((el) => {
    el.style.width = `${el.dataset.progress}%`;
});

if (window.lucide) window.lucide.createIcons();