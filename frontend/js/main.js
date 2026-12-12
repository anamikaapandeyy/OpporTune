/* ============================================================
   OpporTune — main.js
   1. Active Nav
   2. Opportunity Filter
   3. Card → Details (pass data via URL params)
   4. Details Page (read URL params, populate page)
   5. Bookmark Toggle
   6. Tab Switcher
   7. Draft Delete
   8. Form Auto-save
   ============================================================ */

const qs    = (sel, parent = document) => parent.querySelector(sel);
const qsAll = (sel, parent = document) => [...parent.querySelectorAll(sel)];


/* ============================================================
   1. ACTIVE NAV HIGHLIGHTER — all pages
   ============================================================ */
function initActiveNav() {
  const page = window.location.pathname.split('/').pop() || 'index.html';
  qsAll('.nav-links a').forEach(link => {
    link.classList.remove('active');
    if (link.getAttribute('href').split('/').pop() === page) {
      link.classList.add('active');
    }
  });
}


/* ============================================================
   2. FILTER SYSTEM — index.html
   ============================================================ */
function initFilters() {
  const filterButtons = qsAll('.filter-btn');
  const cards         = qsAll('.opportunity-card');
  if (filterButtons.length === 0) return;

  filterButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      filterButtons.forEach(b => b.classList.remove('filter-btn--active'));
      btn.classList.add('filter-btn--active');

      const filter = btn.dataset.filter;
      let visible  = 0;

      cards.forEach(card => {
        const match = filter === 'all' || card.dataset.category === filter;
        card.style.display = match ? '' : 'none';
        if (match) visible++;
      });

      let msg = qs('.no-results');
      if (visible === 0) {
        if (!msg) {
          msg = document.createElement('p');
          msg.className  = 'no-results';
          msg.textContent = 'No opportunities in this category yet.';
          msg.style.cssText = 'text-align:center;color:var(--clr-text-muted);padding:2rem;font-size:.95rem;';
          qs('.listings-grid')?.after(msg);
        }
        msg.style.display = 'block';
      } else if (msg) {
        msg.style.display = 'none';
      }
    });
  });
}


/* ============================================================
   3. CARD → DETAILS PAGE
   index.html + saved.html

   When "View Details" is clicked, we read all data from the
   card's data-* attributes and pass them as URL query params
   to opportunity-details.html. No backend needed.
   ============================================================ */
function initCardLinks() {
  qsAll('.btn-outline[href="opportunity-details.html"]').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();

      const card = link.closest('.opportunity-card');
      if (!card) return;

      // Read data from the card
      const params = new URLSearchParams({
        title:       qs('.card-title',       card)?.textContent?.trim() || '',
        description: qs('.card-description', card)?.textContent?.trim() || '',
        category:    card.dataset.category   || '',
        date:        qs('.card-date',        card)?.textContent?.trim() || '',
        location:    qs('.card-meta',        card)?.textContent?.trim() || '',
        applyLink:   card.dataset.applyLink  || '#',
        prize:       card.dataset.prize      || 'Not specified',
        eligibility: card.dataset.eligibility || 'Open to all students',
        teamSize:    card.dataset.teamSize   || 'Individual or team',
        duration:    card.dataset.duration   || 'See details',
        postedBy:    card.dataset.postedBy   || 'OpporTune Community',
      });

      window.location.href = `opportunity-details.html?${params.toString()}`;
    });
  });
}


/* ============================================================
   4. DETAILS PAGE — opportunity-details.html

   Reads URL params and populates every element on the page.
   Falls back to the existing hardcoded HTML if no params found
   (so the page still looks fine if visited directly).
   ============================================================ */
function initDetailsPage() {
  // Only run on the details page
  if (!qs('.details-layout')) return;

  const params = new URLSearchParams(window.location.search);
  const title  = params.get('title');

  // If no params, leave the hardcoded content as-is
  if (!title) return;

  const category    = params.get('category')    || '';
  const description = params.get('description') || '';
  const date        = params.get('date')        || '';
  const location    = params.get('location')    || '';
  const applyLink   = params.get('applyLink')   || '#';
  const prize       = params.get('prize')       || 'Not specified';
  const eligibility = params.get('eligibility') || 'Open to all students';
  const teamSize    = params.get('teamSize')    || 'Individual or team';
  const duration    = params.get('duration')    || 'See details';
  const postedBy    = params.get('postedBy')    || 'OpporTune Community';

  // Update page title
  document.title = `${title} | OpporTune`;

  // Badge
  const badge = qs('.badge');
  if (badge) {
    badge.textContent = capitalize(category);
    badge.className   = `badge badge--${category}`;
  }

  // Title
  const titleEl = qs('.details-title');
  if (titleEl) titleEl.textContent = title;

  // Meta row
  const metaItems = qsAll('.meta-item');
  if (metaItems[0]) metaItems[0].innerHTML = `<strong>Posted by:</strong> ${postedBy}`;
  if (metaItems[1]) metaItems[1].innerHTML = `<strong>Deadline:</strong> ${date}`;

  // Description — split into paragraphs on sentence boundaries
  const descSection = qs('.details-description');
  if (descSection) {
    // Keep the h2, replace the paragraphs
    const h2 = qs('h2', descSection);
    descSection.innerHTML = '';
    if (h2) descSection.appendChild(h2);

    // Split description into ~2 sentence chunks for readability
    const sentences = description.match(/[^.!?]+[.!?]+/g) || [description];
    const chunkSize = Math.ceil(sentences.length / 2);
    for (let i = 0; i < sentences.length; i += chunkSize) {
      const p = document.createElement('p');
      p.textContent = sentences.slice(i, i + chunkSize).join(' ').trim();
      descSection.appendChild(p);
    }
  }

  // Apply Now button
  const applyBtn = qs('.btn-apply');
  if (applyBtn) {
    applyBtn.href   = applyLink !== '#' ? applyLink : '#';
    applyBtn.target = applyLink !== '#' ? '_blank'  : '';
  }

  // Quick Info sidebar values
  setInfoValue('📍 Location',    location.replace('📍', '').trim());
  setInfoValue('🏆 Prize',       prize);
  setInfoValue('🎓 Eligibility', eligibility);
  setInfoValue('📅 Deadline',    date);
  setInfoValue('👥 Team Size',   teamSize);
  setInfoValue('🗓️ Duration',    duration);
}

/**
 * Finds a quick-info-item by its label emoji+text and sets its value
 */
function setInfoValue(labelText, value) {
  qsAll('.quick-info-item').forEach(item => {
    const label = qs('.info-label', item);
    if (label && label.textContent.trim().startsWith(labelText.trim().slice(0, 3))) {
      const val = qs('.info-value', item);
      if (val) val.textContent = value || '—';
    }
  });
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}


/* ============================================================
   5. BOOKMARK TOGGLE — index.html + saved.html
   ============================================================ */
function initBookmarks() {
  let saved = JSON.parse(localStorage.getItem('oppotune_bookmarks') || '[]');

  qsAll('.btn-bookmark').forEach(btn => {
    const card  = btn.closest('.opportunity-card');
    const title = qs('.card-title', card)?.textContent?.trim();
    if (!title) return;

    // Set initial state
    setBookmarkState(btn, saved.includes(title));

    btn.addEventListener('click', () => {
      const isBookmarked = saved.includes(title);

      if (isBookmarked) {
        saved = saved.filter(t => t !== title);
      } else {
        saved.push(title);
        btn.style.transform = 'scale(1.35)';
        setTimeout(() => (btn.style.transform = ''), 180);
      }

      setBookmarkState(btn, !isBookmarked);
      localStorage.setItem('oppotune_bookmarks', JSON.stringify(saved));
    });
  });
}

function setBookmarkState(btn, isBookmarked) {
  btn.textContent        = '🔖';
  btn.title              = isBookmarked ? 'Remove bookmark' : 'Save opportunity';
  btn.style.background   = isBookmarked ? 'var(--clr-accent-light)' : '';
  btn.style.borderColor  = isBookmarked ? 'var(--clr-accent)'       : '';
}


/* ============================================================
   6. TAB SWITCHER — saved.html
   ============================================================ */
function initTabs() {
  const tabBtns = qsAll('.tab-btn');
  if (tabBtns.length === 0) return;

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('tab-btn--active'));
      btn.classList.add('tab-btn--active');
      qsAll('.tab-panel').forEach(p => p.classList.add('tab-panel--hidden'));
      qs(`#tab-${btn.dataset.tab}`)?.classList.remove('tab-panel--hidden');
    });
  });
}


/* ============================================================
   7. DRAFT DELETE — saved.html
   ============================================================ */
function initDraftDelete() {
  qsAll('.btn-icon--danger').forEach(btn => {
    btn.addEventListener('click', () => {
      const card = btn.closest('.draft-card');
      if (!card) return;

      card.style.transition = 'opacity 200ms ease, transform 200ms ease';
      card.style.opacity    = '0';
      card.style.transform  = 'scale(0.97)';

      setTimeout(() => {
        card.remove();
        // Update count badge
        const remaining  = qsAll('.draft-card').length;
        const badge      = qs('[data-tab="drafts"] .tab-count');
        if (badge) badge.textContent = remaining;

        // Show empty message if 0 left
        if (remaining === 0) {
          const list = qs('.drafts-list');
          if (list) list.innerHTML = `<p style="text-align:center;color:var(--clr-text-muted);padding:2rem;">No drafts yet.</p>`;
        }
      }, 200);
    });
  });
}


/* ============================================================
   8. FORM AUTO-SAVE — post-opportunity.html
   ============================================================ */
function initFormAutosave() {
  const form = qs('.opportunity-form');
  if (!form) return;

  const fields = ['opp-title','opp-description','opp-category',
                  'opp-deadline','opp-location','opp-link'];

  // Restore
  const draft = JSON.parse(localStorage.getItem('oppotune_draft') || '{}');
  fields.forEach(id => {
    const el = qs(`#${id}`);
    if (el && draft[id]) el.value = draft[id];
  });

  // Save on every change
  function save() {
    const d = {}; let filled = 0;
    fields.forEach(id => {
      const el = qs(`#${id}`);
      if (!el) return;
      const v = el.value.trim();
      d[id] = v;
      if (v) filled++;
    });
    localStorage.setItem('oppotune_draft', JSON.stringify(d));
    document.title = `✏️ Draft (${filled}/${fields.length}) — OpporTune`;
  }

  fields.forEach(id => {
    const el = qs(`#${id}`);
    el?.addEventListener('input',  save);
    el?.addEventListener('change', save);
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    localStorage.removeItem('oppotune_draft');
    document.title = 'Post an Opportunity | OpporTune';
    alert('Opportunity published! (Connect backend to make this real)');
  });
}


/* ============================================================
   INIT
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  initActiveNav();
  initFilters();
  initCardLinks();
  initDetailsPage();
  initBookmarks();
  initTabs();
  initDraftDelete();
  initFormAutosave();
});