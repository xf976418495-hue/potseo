(function () {
  if (location.pathname.startsWith('/help')) return;
  if (document.getElementById('potseo-help-widget')) return;

  const link = document.createElement('a');
  link.id = 'potseo-help-widget';
  link.href = '/help/';
  link.setAttribute('aria-label', '打开帮助中心');
  link.title = '查看系统操作指南';
  link.innerHTML = `
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
      <line x1="12" y1="17" x2="12.01" y2="17"></line>
    </svg>
  `;
  if (window.mountPotseoUtility) window.mountPotseoUtility(link);
  else document.body.appendChild(link);
})();
