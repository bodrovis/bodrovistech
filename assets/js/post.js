function ready(fn) {
  if (document.readyState !== 'loading') {
    fn();
  } else {
    document.addEventListener('DOMContentLoaded', fn, { once: true });
  }
}

ready(() => {
  const body = document.body;

  let galleryDialog = null;
  let galleryContent = null;
  let previousBodyOverflow = null;

  /* ===== IMAGE GALLERY ===== */

  function ensureGalleryDialog() {
    if (galleryDialog) return;

    galleryDialog = document.createElement('dialog');
    galleryDialog.className = 'dialog js-image-dialog';
    galleryDialog.setAttribute('aria-label', 'Image preview');

    galleryDialog.innerHTML = `
      <button
        type="button"
        class="js-close-gallery close-dialog"
        aria-label="Close gallery"
        autofocus
      >
        &times;
      </button>

      <div class="dialog-content"></div>
    `;

    galleryContent = galleryDialog.querySelector('.dialog-content');

    galleryDialog
      .querySelector('.js-close-gallery')
      .addEventListener('click', () => galleryDialog.close());

    galleryDialog.addEventListener('click', (e) => {
      if (e.target === galleryDialog) {
        galleryDialog.close();
      }
    });

    galleryDialog.addEventListener('close', () => {
      if (galleryDialog.open) return;

      if (previousBodyOverflow !== null) {
        body.style.overflow = previousBodyOverflow;
        previousBodyOverflow = null;
      }

      galleryContent.replaceChildren();
    });

    body.appendChild(galleryDialog);
  }

  function openGallery(href, preview, caption, alt) {
    ensureGalleryDialog();

    const img = document.createElement('img');
    img.alt = alt;
    img.hidden = !preview;

    if (preview) {
      img.src = preview;
    }

    const loader = document.createElement('div');
    loader.className = 'gallery-loader';
    loader.setAttribute('role', 'status');
    loader.textContent = 'Loading full image…';

    galleryContent.replaceChildren(img, loader);

    if (caption) {
      const p = document.createElement('p');
      p.textContent = caption;
      galleryContent.append(p);
    }

    if (!galleryDialog.open) {
      galleryDialog.showModal();

      if (previousBodyOverflow === null) {
        previousBodyOverflow = body.style.overflow;
      }

      body.style.overflow = 'hidden';
    }

    const fullImage = new Image();

    fullImage.addEventListener('load', () => {
      if (!galleryDialog.open || !img.isConnected) return;

      img.src = fullImage.src;
      img.hidden = false;
      loader.remove();
    }, { once: true });

    fullImage.addEventListener('error', () => {
      if (!galleryDialog.open || !img.isConnected) return;

      loader.classList.add('is-error');
      loader.textContent = 'Could not load full image.';
    }, { once: true });

    fullImage.src = href;
  }

  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;

    const target = e.target.closest('.js-show-gallery');

    if (!target || !target.href || e.defaultPrevented) return;

    // Preserve native browser behavior for modified clicks.
    if (
      e.button !== 0 ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }

    // Fall back to the original link in unsupported browsers.
    if (
      typeof HTMLDialogElement === 'undefined' ||
      typeof HTMLDialogElement.prototype.showModal !== 'function'
    ) {
      return;
    }

    e.preventDefault();

    const href = target.href;
    const preview = target.dataset.preview || '';
    const caption = target.dataset.caption || '';
    const alt = target.querySelector('img')?.getAttribute('alt')
      ?? caption;

    openGallery(href, preview, caption, alt);
  });

  /* ===== SOURCE CITATIONS ===== */

  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;

    const target = e.target.closest('.js-show-source');

    if (!target) return;

    e.preventDefault();

    const citation = target.closest('.source-citation');
    const content = citation?.querySelector('.source-content');

    if (!content) return;

    const isOpen = !content.hidden;

    document.querySelectorAll(
      '.source-content:not([hidden])'
    ).forEach((source) => {
      source.hidden = true;

      const link = source
        .closest('.source-citation')
        ?.querySelector('.js-show-source');

      link?.setAttribute('aria-expanded', 'false');
    });

    if (!isOpen) {
      content.hidden = false;
      target.setAttribute('aria-expanded', 'true');
    }
  });
});