import { DEFAULT_RESUME_SECTION_ORDER, getResumeFieldStyle, getResumeItemKey } from "./resumeFormatting";

const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const field = (resume, key, content, defaults = {}, tag = 'span') => {
  if (content === null || content === undefined || content === '') return '';
  const style = getResumeFieldStyle(resume, key, defaults);
  const inlineStyle = [
    style.fontSize ? `font-size:${style.fontSize}pt` : '',
    `color:${style.color}`,
  ].filter(Boolean).join(';');
  return `<${tag} class="resume-field" data-field-key="${escapeHtml(key)}" style="${inlineStyle}">${content}</${tag}>`;
};

const bullets = (resume, key, text) => {
  const entries = String(text || '').split(/\r?\n|•/).map((line) => line.trim()).filter(Boolean);
  if (!entries.length) return '';
  return field(resume, key, `<ul>${entries.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`, {}, 'div');
};

export const buildResumePreviewHtml = (resume, { interactive = false } = {}) => {
  if (!resume) throw new Error('Resume not found on this device');
  const personal = resume.personal || {};
  const fullName = [personal.firstName, personal.lastName].filter(Boolean).join(' ') || 'Your Name';
  const firstName = field(resume, 'personal.firstName', escapeHtml(personal.firstName), { fontSize: 25 }, 'span');
  const lastName = field(resume, 'personal.lastName', escapeHtml(personal.lastName), { fontSize: 25 }, 'span');
  const name = [firstName, lastName].filter(Boolean).join(' ') || field(resume, 'personal.name', escapeHtml(fullName), { fontSize: 25 }, 'span');
  const dateFields = (sectionName, key, item) => {
    const startDate = field(resume, `${sectionName}.${key}.startDate`, escapeHtml(item.startDate), { fontSize: 9, color: '#475569' });
    const endValue = item.isCurrent ? 'Present' : item.endDate;
    const endDate = field(resume, `${sectionName}.${key}.endDate`, escapeHtml(endValue), { fontSize: 9, color: '#475569' });
    return [startDate, endDate].filter(Boolean).join(' - ');
  };
  const contact = [
    ['personal.email', personal.email],
    ['personal.phone', personal.phone],
    ['personal.location', personal.location],
    ['personal.linkedinUrl', personal.linkedinUrl],
    ['personal.websiteUrl', personal.websiteUrl],
  ].filter(([, value]) => value)
    .map(([key, value]) => field(resume, key, escapeHtml(value), { fontSize: 9, color: '#475569' }))
    .join(' | ');

  const section = (title, items, render) => `
    <section><h2>${field(resume, `section.${title.toLowerCase()}`, title, { fontSize: 12 }, 'span')}</h2>
      ${items?.length ? items.map(render).join('') : '<p class="empty">No information added yet.</p>'}
    </section>`;

  const orderedItems = (sectionName, items = []) => {
    const savedOrder = resume.formatting?.entryOrder?.[sectionName];
    if (!Array.isArray(savedOrder)) return items;
    const itemMap = new Map(items.map((item) => [getResumeItemKey(item, sectionName), item]));
    const orderedKeys = [...new Set([...savedOrder, ...itemMap.keys()])];
    return orderedKeys.map((key) => itemMap.get(key)).filter(Boolean);
  };
  const blocks = {
    header: `<header>
      <h1>${name}</h1>
      <div class="contact">${contact}</div>
    </header>`,
    summary: personal.professionalSummary
      ? `<p class="summary">${field(resume, 'personal.professionalSummary', escapeHtml(personal.professionalSummary), { fontSize: 11 }, 'span')}</p>`
      : '',
    education: section('Education', orderedItems('education', resume.education), (item) => {
      const key = getResumeItemKey(item, 'education');
      return `<article>
        <div class="row"><strong>${field(resume, `education.${key}.school`, escapeHtml(item.school), { fontSize: 11 }, 'span')}</strong><time>${dateFields('education', key, item)}</time></div>
        <div class="row"><span class="subtle">${[
          field(resume, `education.${key}.degree`, escapeHtml(item.degree), { fontSize: 9, color: '#475569' }),
          field(resume, `education.${key}.field`, escapeHtml(item.field), { fontSize: 9, color: '#475569' }),
        ].filter(Boolean).join(' in ')}</span></div>
        ${item.achievements ? `<p>${field(resume, `education.${key}.achievements`, escapeHtml(item.achievements))}</p>` : ''}
        ${item.gpa ? `<p>${field(resume, `education.${key}.gpa`, `GPA: ${escapeHtml(item.gpa)}`)}</p>` : ''}
      </article>`;
    }),
    experience: section('Experience', orderedItems('experience', resume.experience), (item) => {
      const key = getResumeItemKey(item, 'experience');
      return `<article>
        <div class="row"><strong>${field(resume, `experience.${key}.jobTitle`, escapeHtml(item.jobTitle || item.company))}</strong><time>${dateFields('experience', key, item)}</time></div>
        <p class="subtle">${field(resume, `experience.${key}.company`, escapeHtml(item.company), { fontSize: 9, color: '#475569' })}${item.location ? ` · ${field(resume, `experience.${key}.location`, escapeHtml(item.location), { fontSize: 9, color: '#475569' })}` : ''}</p>
        ${bullets(resume, `experience.${key}.description`, item.description)}
      </article>`;
    }),
    projects: section('Projects', orderedItems('projects', resume.projects), (item) => {
      const key = getResumeItemKey(item, 'projects');
      const links = [
        ['liveUrl', item.liveUrl],
        ['repoUrl', item.repoUrl],
      ].filter(([, value]) => value)
        .map(([fieldName, value]) => field(resume, `projects.${key}.${fieldName}`, escapeHtml(value)))
        .join(' | ');
      return `<article>
        <div class="row"><strong>${field(resume, `projects.${key}.projectName`, escapeHtml(item.projectName))}</strong><time>${dateFields('projects', key, item)}</time></div>
        <p class="subtle">${field(resume, `projects.${key}.technologies`, escapeHtml(item.technologies), { fontSize: 9, color: '#475569' })}</p>
        ${bullets(resume, `projects.${key}.description`, item.description)}
        ${links ? field(resume, `projects.${key}.links`, links) : ''}
      </article>`;
    }),
    skills: `<section><h2>${field(resume, 'section.skills', 'Skills', { fontSize: 12 }, 'span')}</h2>
      ${resume.skills?.length ? `<p>${orderedItems('skills', resume.skills).map((skill) => {
        const key = getResumeItemKey(skill, 'skill');
        return field(resume, `skills.${key}.name`, escapeHtml(skill.name || skill.skillName || skill));
      }).join(' · ')}</p>` : '<p class="empty">No information added yet.</p>'}
    </section>`,
  };
  const savedOrder = Array.isArray(resume.formatting?.sectionOrder) ? resume.formatting.sectionOrder : [];
  const sectionOrder = [...new Set([...savedOrder, ...DEFAULT_RESUME_SECTION_ORDER])]
    .filter((key) => Object.prototype.hasOwnProperty.call(blocks, key));
  const orderedBlocks = sectionOrder.map((key) => blocks[key]).filter(Boolean).join('');
  const templateId = Number(resume.template?.id ?? resume.templateId);
  const templateClass = [5, 6, 7].includes(templateId) ? `template-${templateId}` : '';
  const templateStyles = {
    5: `
      .template-5 header{text-align:left;border-bottom:1px solid #cbd5e1;padding-bottom:18px}
      .template-5 h1{font-size:29pt;letter-spacing:-.03em}
      .template-5 h2{color:#0f766e;text-transform:none;letter-spacing:0;border:0;border-left:3px solid #0f766e;padding:0 0 0 8px}
      .template-5 section{margin:19px 0}
    `,
    6: `
      .template-6 header{text-align:left;background:#1e293b;border:0;border-radius:8px;padding:22px;margin:-24px -24px 20px}
      .template-6 header h1,.template-6 header .resume-field{color:#fff!important}
      .template-6 .contact,.template-6 .contact .resume-field{color:#e2e8f0!important}
      .template-6 h2{color:#1e293b;border-bottom:2px solid #1e293b}
      .template-6 section{margin:18px 0}
    `,
    7: `
      .template-7{font-family:Georgia,'Times New Roman',serif}
      .template-7 header{border-bottom:3px double #64748b}
      .template-7 h1{font-size:25pt}
      .template-7 h2{color:#334155;text-transform:none;letter-spacing:0;border-bottom:1px solid #64748b}
      .template-7 article{margin:12px 0}
    `,
  }[templateId] || '';
  const interactiveStyles = interactive
    ? '.resume-field{cursor:pointer;touch-action:manipulation}.resume-field:hover,.resume-field:active{outline:1px dashed #60a5fa;outline-offset:2px;border-radius:2px}.resume-field.is-selected{outline:2px solid #3b82f6;outline-offset:2px;border-radius:2px}'
    : '';
  const interactiveScript = interactive
    ? `<script>
      document.addEventListener('click',function(event){
        const element=event.target.closest('.resume-field[data-field-key]');
        if(!element)return;
        event.preventDefault();
        document.querySelectorAll('.resume-field.is-selected').forEach(function(selected){selected.classList.remove('is-selected')});
        element.classList.add('is-selected');
        const anchor=event.target.nodeType===1?event.target:event.target.parentElement;
        const bounds=anchor.getBoundingClientRect();
        const computedStyle=window.getComputedStyle(element);
        const rgb=computedStyle.color.match(/\d+/g);
        const color=rgb?'#'+rgb.slice(0,3).map(function(channel){return Number(channel).toString(16).padStart(2,'0')}).join('').toUpperCase():'#141821';
        const message=JSON.stringify({
          type:'resume-field-selected',
          key:element.dataset.fieldKey,
          label:element.textContent.trim(),
          fontSize:Math.round(parseFloat(computedStyle.fontSize)*0.75)||11,
          color:color,
          x:bounds.left,
          y:bounds.top,
          width:bounds.width,
          height:bounds.height,
          viewportWidth:window.innerWidth,
          viewportHeight:window.innerHeight
        });
        if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(message);
        else if(window.parent!==window)window.parent.postMessage(message,'*');
      });
      window.updateResumeFieldStyle=function(key,style){
        const element=Array.from(document.querySelectorAll('.resume-field[data-field-key]')).find(function(field){return field.dataset.fieldKey===key});
        if(!element)return;
        if(style.fontSize)element.style.fontSize=style.fontSize+'pt';
        if(style.color)element.style.color=style.color;
      };
    </script>`
    : '';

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
      ${interactiveStyles}
      ${templateStyles}
      @media screen{body{background:#e5e7eb}main{min-height:100vh;box-shadow:0 2px 12px #0002}}
    </style></head>
    <body class="${templateClass}"><main>
      ${orderedBlocks}
    </main>${interactiveScript}</body></html>`;
  return html;
};
