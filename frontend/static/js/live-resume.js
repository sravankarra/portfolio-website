(() => {
  const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  function showResumeState(container, title, message, icon = 'fas fa-file-pdf') {
    container.innerHTML = `
      <div class="resume-empty-state" role="status" aria-live="polite">
        <i class="${icon}" aria-hidden="true"></i>
        <p class="eyebrow">${escapeHtml(title)}</p>
        <p class="resume-empty-copy">${escapeHtml(message)}</p>
      </div>
    `;
  }

  function renderSection(section, sidebar = false) {
    const heading = String(section.heading || 'Details');
    const isSkills = /skill/i.test(heading);
    const isLanguages = /language/i.test(heading);
    const lines = (section.lines || []).map((line) => String(line || '').trim()).filter(Boolean);
    const isEntryHeading = (value) => {
      const letters = value.match(/[A-Za-z]/g) || [];
      const words = value.match(/[A-Za-z][A-Za-z0-9+#/-]*/g) || [];
      const capitalizedWords = words.filter((word) => /^[A-Z]/.test(word)).length;
      const allCaps = letters.length > 0 && letters.join('') === letters.join('').toUpperCase();
      const titleCase = words.length >= 2 && capitalizedWords / words.length >= 0.65;
      return value.length >= 5 && (allCaps || titleCase) && !value.includes(':') && !/[.!?]$/.test(value);
    };
    const isPeriod = (value) => /^(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+\d{4}|(?:19|20)\d{2}\b|present|current|completed)/i.test(value);

    let content;
    if (/project/i.test(heading)) {
      const projects = [];
      let project = null;
      lines.forEach((value) => {
        if (isEntryHeading(value)) {
          if (project) projects.push(project);
          project = { title: value, lines: [] };
        } else if (project) {
          project.lines.push(value);
        } else {
          project = { title: '', lines: [value] };
        }
      });
      if (project) projects.push(project);
      content = projects.map((item) => `
        <article class="resume-project-card">
          ${item.title ? `<h3>${escapeHtml(item.title)}</h3>` : ''}
          <div class="resume-project-description">
            ${item.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
          </div>
        </article>
      `).join('');
    } else {
      content = lines.map((value) => {
        if (isSkills || isLanguages) {
          const divider = value.indexOf(':');
          const label = isSkills && divider > 0 && divider < 42 ? value.slice(0, divider).trim() : '';
          const rawSkills = label ? value.slice(divider + 1) : value;
          const skills = rawSkills.split(/[,;|•]/).map((skill) => skill.trim()).filter(Boolean);
          return `
            ${label ? `<h3 class="resume-side-label">${escapeHtml(label)}</h3>` : ''}
            <div class="resume-skill-tags">${skills.map((skill) => `<span>${escapeHtml(skill)}</span>`).join('')}</div>
          `;
        }
        if (isPeriod(value)) {
          return `<span class="resume-period">${escapeHtml(value)}</span>`;
        }
        if (isEntryHeading(value)) {
          return `<h3 class="resume-entry-title">${escapeHtml(value)}</h3>`;
        }
        return `<p>${escapeHtml(value)}</p>`;
      }).join('');
    }

    const type = /profile|summary|objective/i.test(heading)
      ? ' resume-profile-card'
      : /experience/i.test(heading)
        ? ' resume-experience-block'
        : /education/i.test(heading)
          ? ' resume-education-block'
          : /project/i.test(heading)
            ? ' resume-projects-block'
            : '';
    return `
      <section class="${sidebar ? 'resume-side-block' : `resume-content-block${type}`}">
        <p class="eyebrow">${escapeHtml(heading)}</p>
        <div class="${sidebar ? 'resume-side-content' : 'resume-main-content'}">${content}</div>
      </section>
    `;
  }

  async function loadResumeData() {
    let uploadedData = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await fetch('/api/portfolio', { cache: 'no-store' });
      if (response.status === 204) {
        uploadedData = null;
      } else {
        if (!response.ok) {
          let message = 'Could not check for an uploaded resume. Please try again later.';
          try {
            const payload = await response.json();
            if (payload.error) message = payload.error;
          } catch {
            // Keep the generic message when the server does not return JSON.
          }
          throw new Error(message);
        }
        const data = await response.json();
        uploadedData = data.personal_info?.resume === '/resume/download' ? data : null;
        if (uploadedData && Array.isArray(data.resume_details?.sections) && data.resume_details.sections.length) {
          return data;
        }
      }
      if (attempt < 3) await new Promise((resolve) => window.setTimeout(resolve, 300));
    }
    if (uploadedData) {
      throw new Error('The resume is uploaded, but its details are not ready. Please refresh shortly or upload it again.');
    }
    return null;
  }

  async function updateResumePage() {
    const resumeContainer = window.document.querySelector('.resume-doc');
    if (!resumeContainer) return;
    const data = await loadResumeData();
    if (!data) {
      showResumeState(resumeContainer, 'No resume uploaded', 'No resume was found. Upload a PDF, DOC, or DOCX in the admin panel to display it here.');
      return;
    }
    const details = data?.resume_details;
    if (!details || !Array.isArray(details.sections) || !details.sections.length) {
      throw new Error('The uploaded resume has no readable details. Please upload a text-based PDF, DOC, or DOCX.');
    }

    const nameValue = String(details.name || 'Resume');
    const name = escapeHtml(nameValue);
    const title = escapeHtml(details.title || '');
    const email = escapeHtml(details.email || '');
    const phone = escapeHtml(details.phone || '');
    const sidebarSections = details.sections
      .filter((section) => /skill|language/i.test(section.heading || ''))
      .map((section) => renderSection(section, true))
      .join('');
    const mainSections = details.sections
      .filter((section) => !/skill|language/i.test(section.heading || ''))
      .map((section) => renderSection(section))
      .join('');
    const socials = (data.social_links || []).filter((social) =>
      /^(https?:\/\/|mailto:|tel:)/i.test(String(social.url || ''))
      && !String(social.platform || '').toLowerCase().includes('mail')
    ).map((social) => `
      <a class="resume-contact-item hover-target" href="${escapeHtml(social.url)}" target="_blank" rel="noopener">
        <i class="${escapeHtml(social.icon || 'fas fa-link')}"></i>${escapeHtml(social.platform || 'Link')}
      </a>
    `).join('');

    resumeContainer.innerHTML = `
      <header class="resume-head">
        <div class="resume-heading">
          <p class="eyebrow">curriculum vitae</p>
          <h1 class="hero-name">${name}</h1>
          ${title ? `<p class="hero-sub">${title}</p>` : ''}
        </div>
        <a class="resume-download hover-target" href="/resume/download"><span>Download</span><i class="fas fa-arrow-down"></i></a>
      </header>
      <div class="resume-layout">
        <aside class="resume-sidebar">
          <section class="resume-side-block">
            <p class="eyebrow">contact</p>
            ${email ? `<a class="resume-contact-item hover-target" href="mailto:${email}"><i class="fas fa-envelope"></i>${email}</a>` : ''}
            ${phone ? `<a class="resume-contact-item hover-target" href="tel:${escapeHtml(phone.replace(/[^\d+]/g, ''))}"><i class="fas fa-phone"></i>${phone}</a>` : ''}
            ${socials}
          </section>
          ${sidebarSections}
        </aside>
        <main class="resume-main">${mainSections}</main>
      </div>
    `;

    const footerName = window.document.querySelector('.resume-section footer span');
    if (footerName) footerName.textContent = `© 2026 ${details.name || 'Resume'}`;
  }

  updateResumePage().catch((error) => {
    const resumeDocument = window.document.querySelector('.resume-doc');
    if (!resumeDocument) return;
    const message = error instanceof Error ? error.message : 'Could not load the uploaded resume. Please try again later.';
    showResumeState(resumeDocument, 'Resume unavailable', message);
  });
})();
