const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const dateRange = (item) => [item?.startDate, item?.isCurrent ? 'Present' : item?.endDate]
  .filter(Boolean)
  .join(' - ');

const bullets = (text) => {
  const entries = String(text || '').split(/\r?\n|•/).map((line) => line.trim()).filter(Boolean);
  return entries.length ? `<ul>${entries.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>` : '';
};

export const buildResumePreviewHtml = (resume) => {
  if (!resume) throw new Error('Resume not found on this device');
  const personal = resume.personal || {};
  const fullName = [personal.firstName, personal.lastName].filter(Boolean).join(' ') || 'Your Name';
  const contact = [personal.email, personal.phone, personal.location, personal.linkedinUrl, personal.websiteUrl]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' | ');

  const section = (title, items, render) => `
    <section><h2>${title}</h2>
      ${items?.length ? items.map(render).join('') : '<p class="empty">No information added yet.</p>'}
    </section>`;

  const html = `<!doctype html>
    <html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${escapeHtml(resume.title || fullName)}</title>
    <style>
      @page{size:Letter;margin:0.55in}
      *{box-sizing:border-box}
      body{margin:0;color:#141821;font:11pt Arial,Helvetica,sans-serif;line-height:1.45}
      main{max-width:820px;margin:0 auto;padding:24px;background:#fff}
      header{text-align:center;border-bottom:2px solid #3b82f6;padding-bottom:14px;margin-bottom:16px}
      h1{font-size:25pt;margin:0 0 6px}
      .contact{font-size:9pt;color:#475569}
      .summary{margin:14px 0}
      section{margin:15px 0;break-inside:avoid}
      h2{font-size:12pt;text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin:0 0 8px}
      article{margin:9px 0;break-inside:avoid}
      .row{display:flex;justify-content:space-between;gap:12px}
      .row strong{font-size:11pt}
      time,.subtle{font-size:9pt;color:#475569}
      p{margin:4px 0}
      ul{margin:4px 0;padding-left:20px}
      li{margin:2px 0}
      .empty{color:#64748b;font-style:italic}
      @media screen{body{background:#e5e7eb}main{min-height:100vh;box-shadow:0 2px 12px #0002}}
    </style></head>
    <body><main>
      <header><h1>${escapeHtml(fullName)}</h1><div class="contact">${contact}</div></header>
      ${personal.professionalSummary ? `<p class="summary">${escapeHtml(personal.professionalSummary)}</p>` : ''}
      ${section('Education', resume.education, (item) => `<article>
        <div class="row"><strong>${escapeHtml(item.school)}</strong><time>${escapeHtml(dateRange(item))}</time></div>
        <div class="row"><span class="subtle">${escapeHtml([item.degree, item.field].filter(Boolean).join(' in '))}</span></div>
        ${item.achievements ? `<p>${escapeHtml(item.achievements)}</p>` : ''}
        ${item.gpa ? `<p>GPA: ${escapeHtml(item.gpa)}</p>` : ''}
      </article>`)}
      ${section('Experience', resume.experience, (item) => `<article>
        <div class="row"><strong>${escapeHtml(item.jobTitle || item.company)}</strong><time>${escapeHtml(dateRange(item))}</time></div>
        <p class="subtle">${escapeHtml(item.company)}${item.location ? ` · ${escapeHtml(item.location)}` : ''}</p>
        ${bullets(item.description)}
      </article>`)}
      ${section('Projects', resume.projects, (item) => `<article>
        <div class="row"><strong>${escapeHtml(item.projectName)}</strong><time>${escapeHtml(dateRange(item))}</time></div>
        <p class="subtle">${escapeHtml(item.technologies)}</p>${bullets(item.description)}
        ${[item.liveUrl, item.repoUrl].filter(Boolean).map(escapeHtml).join(' | ')}
      </article>`)}
      <section><h2>Skills</h2>
        ${resume.skills?.length ? `<p>${resume.skills.map((skill) => escapeHtml(skill.name || skill.skillName || skill)).join(' · ')}</p>` : '<p class="empty">No information added yet.</p>'}
      </section>
    </main></body></html>`;
  return html;
};
