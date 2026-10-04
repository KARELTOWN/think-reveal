export function useShareLink() {
  const { user } = useUserSession()
  const config = useRuntimeConfig()
  const base = config.public.siteUrl.replace(/\/$/, '')
  const url = computed(() => `${base}/${user.value?.username ?? ''}`)
  const display = computed(() => url.value.replace(/^https?:\/\//, ''))
  const copied = ref(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(url.value)
    } catch {
      const t = document.createElement('textarea')
      t.value = url.value
      document.body.appendChild(t)
      t.select()
      document.execCommand('copy')
      t.remove()
    }
    copied.value = true
    setTimeout(() => (copied.value = false), 2200)
  }
  return { url, display, copied, copy }
}
