export type ShareNetwork = 'whatsapp' | 'telegram' | 'x' | 'facebook'

export const SHARE_NETWORKS: { id: ShareNetwork; name: string; icon: string; clipboardHint: string }[] = [
  { id: 'whatsapp', name: 'WhatsApp', icon: 'simple-icons:whatsapp', clipboardHint: 'colle-la dans ton message' },
  { id: 'telegram', name: 'Telegram', icon: 'simple-icons:telegram', clipboardHint: 'colle-la dans ton message' },
  { id: 'x', name: 'X', icon: 'simple-icons:x', clipboardHint: 'colle-la dans ton post' },
  { id: 'facebook', name: 'Facebook', icon: 'simple-icons:facebook', clipboardHint: 'colle-la dans ton post' },
]
/** Instagram, Snapchat et TikTok n'ont aucun lien de partage web : seule la feuille de partage du système peut leur transmettre l'image. */
export const APP_ONLY_NETWORKS = [
  { id: 'instagram', name: 'Instagram', icon: 'simple-icons:instagram' },
  { id: 'snapchat', name: 'Snapchat', icon: 'simple-icons:snapchat' },
  { id: 'tiktok', name: 'TikTok', icon: 'simple-icons:tiktok' },
]

export function networkIntentUrl(n: ShareNetwork, link: string): string {
  const text = `Envoie-moi un message anonyme : ${link}`
  const e = encodeURIComponent
  switch (n) {
    case 'whatsapp': return `https://wa.me/?text=${e(text)}`
    case 'telegram': return `https://t.me/share/url?url=${e(link)}&text=${e('Envoie-moi un message anonyme')}`
    case 'x': return `https://twitter.com/intent/tweet?text=${e(text)}`
    case 'facebook': return `https://www.facebook.com/sharer/sharer.php?u=${e(link)}`
  }
}

/**
 * Partage de l'image d'une carte. Ce qu'une page web peut réellement faire :
 * - feuille de partage du système avec le fichier (navigator.share + files) : mobiles et quelques navigateurs de bureau ;
 * - sinon : copier l'image dans le presse-papiers (à coller soi-même) et ouvrir l'intention de partage web du réseau ;
 * - toujours : télécharger le PNG.
 * Aucune page ne peut pousser une image directement dans WhatsApp, Instagram, etc. sans l'une de ces voies.
 */
export function useCardShare(getBlob: () => Promise<Blob>, opts: { fileName: MaybeRefOrGetter<string>; link: Ref<string> }) {
  const { toast } = useConfirm()
  const canShareFiles = ref(false)
  const canCopyImage = ref(false)
  const busy = ref(false)
  const status = ref('')
  const statusKind = ref<'ok' | 'error'>('ok')

  onMounted(() => {
    try {
      const probe = new File([new Blob(['x'], { type: 'image/png' })], 'thinkreveal.png', { type: 'image/png' })
      canShareFiles.value = typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] })
    } catch { canShareFiles.value = false }
    canCopyImage.value = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
  })

  function say(msg: string, kind: 'ok' | 'error' = 'ok') {
    status.value = msg
    statusKind.value = kind
  }
  const shareText = () => `Envoie-moi un message anonyme : ${opts.link.value}`

  async function toFile(): Promise<File | undefined> {
    try {
      return new File([await getBlob()], toValue(opts.fileName), { type: 'image/png' })
    } catch {
      say("Impossible de créer l'image, réessaie.", 'error')
      return undefined
    }
  }

  /** Feuille de partage système avec l'image. Renvoie false si ce n'était pas possible (l'annulation est un succès silencieux). */
  async function shareFile(): Promise<boolean> {
    const file = await toFile()
    if (!file) return true // erreur déjà annoncée
    if (!navigator.canShare?.({ files: [file] })) {
      say("Ton navigateur ne peut pas partager l'image directement. Utilise « Copier l'image » ou « Télécharger ».", 'error')
      return false
    }
    try {
      await navigator.share({ files: [file], text: shareText(), url: opts.link.value })
      say('')
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return true // annulé par l'utilisateur : pas une erreur
      say("Le partage n'a pas abouti. Essaie « Télécharger » puis publie l'image depuis ta galerie.", 'error')
    }
    return true
  }

  async function download(): Promise<boolean> {
    const file = await toFile()
    if (!file) return false
    try {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(file)
      a.download = toValue(opts.fileName)
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      say('Image téléchargée. Publie-la depuis ta galerie ou tes fichiers.')
      return true
    } catch {
      say("Le téléchargement n'a pas fonctionné. Fais un appui long sur l'image pour l'enregistrer.", 'error')
      return false
    }
  }

  /** Copie l'image dans le presse-papiers. Renvoie true si c'est fait. */
  async function copyImage(announce = true): Promise<boolean> {
    if (!canCopyImage.value) {
      say("Ton navigateur ne permet pas de copier l'image. Utilise « Télécharger ».", 'error')
      return false
    }
    try {
      // On passe la promesse du blob : Safari exige d'écrire dans le même geste que le clic.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': getBlob() })])
      if (announce) { say('Image copiée : colle-la dans ton message ou ton post.'); void toast('Image copiée : colle-la dans ton message / ton post') }
      return true
    } catch {
      say("Impossible de copier l'image (autorisation refusée ?). Utilise « Télécharger ».", 'error')
      return false
    }
  }

  function openIntent(url: string) {
    // noopener : la page du réseau n'a aucun accès à la nôtre (et window.open renvoie alors toujours null).
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  /** Bouton « Partager » principal. */
  async function share() {
    if (busy.value) return
    busy.value = true
    try {
      if (canShareFiles.value) await shareFile()
      else if (await copyImage(false)) {
        say("Ton navigateur n'a pas de feuille de partage avec image : l'image est copiée, colle-la dans l'app de ton choix.")
        void toast("Image copiée : colle-la dans l'app de ton choix")
      }
    } finally { busy.value = false }
  }

  /** Bouton d'un réseau à lien web : feuille système si possible, sinon presse-papiers + intention de partage web. */
  async function shareTo(n: ShareNetwork) {
    if (busy.value) return
    busy.value = true
    try {
      if (canShareFiles.value) {
        await shareFile()
        return
      }
      const net = SHARE_NETWORKS.find((x) => x.id === n)!
      const copied = await copyImage(false)
      openIntent(networkIntentUrl(n, opts.link.value))
      if (copied) {
        say(`Image copiée : ${net.clipboardHint}.`)
        void toast(`Image copiée : ${net.clipboardHint}`)
      } else {
        void toast("Image non copiée : télécharge-la pour la joindre", 'info')
      }
    } finally { busy.value = false }
  }

  return { canShareFiles, canCopyImage, busy, status, statusKind, share, shareTo, shareFile, download, copyImage }
}
