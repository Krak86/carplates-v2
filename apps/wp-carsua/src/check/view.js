// Opens carsua.app/<query>. The app normalizes plates and VINs itself: only trim here.
function setUp(form) {
  const input = form.querySelector('input[name="q"]')
  if (!input) {
    return
  }

  form.addEventListener('submit', event => {
    event.preventDefault()
    const query = input.value.trim()
    if (!query) {
      return
    }

    const { base, lang, ref } = form.dataset
    const params = new URLSearchParams({ lang, ref })
    window.open(`${base}/${encodeURIComponent(query)}?${params}`, '_blank', 'noopener')
  })

  form.hidden = false
  const fallback = form.parentElement.querySelector('.carsua-check__fallback')
  if (fallback) {
    fallback.hidden = true
  }
}

function setUpAll() {
  document.querySelectorAll('form[data-carsua-check]').forEach(setUp)
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setUpAll)
} else {
  setUpAll()
}
