const input = document.getElementById('help-search');
const sections = [...document.querySelectorAll('.help-section')];
const empty = document.getElementById('empty-search');

input?.addEventListener('input', () => {
  const keyword = input.value.trim().toLowerCase();
  let visible = 0;
  sections.forEach((section) => {
    const matched = !keyword || section.textContent.toLowerCase().includes(keyword);
    section.classList.toggle('hidden-by-search', !matched);
    if (matched) visible += 1;
  });
  if (empty) empty.style.display = visible ? 'none' : 'block';
});
