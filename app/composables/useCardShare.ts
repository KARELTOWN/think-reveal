import { classifyShareError, otherShareMessage, SHARE_MESSAGES, shareErrorName } from '~/utils/shareErrors'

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

/** Ce que useCardShare attend de l'export : le fichier s'il est déjà prêt (jamais de calcul) et, sinon, une demande prioritaire. */
export interface CardImageSource {
  peek: () => Blob | undefined
  request: () => Promise<Blob>
  ready: Ref<boolean>
}

/**
 * Partage de l'image d'une carte. Ce qu'une page web peut réellement faire :
 * - feuille de partage du système avec le fichier (navigator.share + files) : mobiles et quelques navigateurs de bureau ;
 * - sinon : copier l'image dans le presse-papiers (à coller soi-même) et ouvrir l'intention de partage web du réseau ;
 * - toujours : télécharger le PNG.
 * Aucune page ne peut pousser une image directement dans WhatsApp, Instagram, etc. sans l'une de ces voies.
 *
 * Règle d'or : navigator.share() et clipboard.write() exigent une activation utilisateur récente (quelques secondes
 * sous Chrome, environ une seconde sous Safari). Ils sont donc appelés SYNCHRONEMENT dans le gestionnaire du clic, avec
 * l'image déjà préparée (useCardExport) : aucun `await` avant. Si l'image n'est pas encore prête, on la demande en
 * priorité, on le dit, et on laisse l'utilisateur retoucher le bouton (le geste n'est pas consommé à vide).
 */
export function useCardShare(src: CardImageSource, opts: { fileName: MaybeRefOrGetter<string>; link: Ref<string> }) {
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
  const MAKE_FAILED = "Impossible de créer l'image, réessaie."

  /**
   * L'image prête, tout de suite, ou `undefined` : on lance alors sa préparation prioritaire et on invite à retoucher
   * le bouton dès qu'elle est prête (une action qui doit s'exécuter dans le geste ne peut pas attendre l'export).
   */
  function prepared(): Blob | undefined {
    const blob = src.peek()
    if (blob) return blob
    say(SHARE_MESSAGES.preparing)
    src.request().then(
      () => { if (status.value === SHARE_MESSAGES.preparing) say(SHARE_MESSAGES.ready) },
      () => say(MAKE_FAILED, 'error'),
    )
    return undefined
  }

  const toFile = (blob: Blob) => new File([blob], toValue(opts.fileName), { type: 'image/png' })

  /**
   * Feuille de partage système avec l'image. « done » : terminé (succès, annulation ou erreur déjà annoncée) ;
   * « unsupported » : le partage de fichiers n'existe pas ici, l'appelant bascule sur le presse-papiers.
   * Appelée sans `await` préalable : navigator.share part dans le geste du clic.
   */
  async function sheet(blob: Blob): Promise<'done' | 'unsupported'> {
    const file = toFile(blob)
    if (!navigator.canShare?.({ files: [file] })) return 'unsupported'
    try {
      await navigator.share({ files: [file], text: shareText(), url: opts.link.value })
      say('')
      return 'done'
    } catch (e) {
      const kind = classifyShareError(e)
      if (kind === 'abort') { say(''); return 'done' } // annulé par l'utilisateur : pas une erreur
      if (kind === 'gesture') { say(SHARE_MESSAGES.gesture); return 'done' }
      if (kind === 'unsupported') return 'unsupported'
      console.error(`[partage] navigator.share a échoué : ${shareErrorName(e)}`, e)
      say(otherShareMessage(e), 'error')
      return 'done'
    }
  }

  /** Copie dans le presse-papiers. `image` : le fichier prêt, ou une promesse (le navigateur l'attend). Appel synchrone dans le geste. */
  async function writeClipboard(image: Blob | Promise<Blob>): Promise<boolean> {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })])
      return true
    } catch (e) {
      console.error(`[partage] copie dans le presse-papiers refusée : ${shareErrorName(e)}`, e)
      if (classifyShareError(e) === 'gesture') say("Touche à nouveau pour copier l'image, ou utilise « Télécharger ».", 'error')
      else say("Impossible de copier l'image. Utilise « Télécharger ».", 'error')
      return false
    }
  }

  /** Feuille de partage système (boutons Instagram, Snapchat, TikTok). */
  async function shareFile(): Promise<void> {
    if (busy.value) return
    const blob = prepared()
    if (!blob) return
    busy.value = true
    try {
      if (await sheet(blob) === 'unsupported') {
        canShareFiles.value = false
        if (await writeClipboard(blob)) {
          say("Le partage direct n'est pas disponible ici : l'image est copiée, ouvre l'app et colle-la.")
          void toast("Image copiée : ouvre l'app et colle-la", 'info')
        }
      }
    } finally { busy.value = false }
  }

  async function download(): Promise<boolean> {
    if (busy.value) return false
    busy.value = true
    try {
      let blob = src.peek()
      if (!blob) {
        say("Préparation de l'image…")
        try { blob = await src.request() } catch { say(MAKE_FAILED, 'error'); return false }
      }
      const file = toFile(blob)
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
    } finally { busy.value = false }
  }

  /** Copie l'image dans le presse-papiers. Renvoie true si c'est fait. La promesse est acceptée : l'appel reste dans le geste. */
  async function copyImage(announce = true): Promise<boolean> {
    if (!canCopyImage.value) {
      say("Ton navigateur ne permet pas de copier l'image. Utilise « Télécharger ».", 'error')
      return false
    }
    const ok = await writeClipboard(src.peek() ?? src.request())
    if (ok && announce) { say('Image copiée : colle-la dans ton message ou ton post.'); void toast('Image copiée : colle-la dans ton message / ton post') }
    return ok
  }

  function openIntent(url: string) {
    // noopener : la page du réseau n'a aucun accès à la nôtre (et window.open renvoie alors toujours null).
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  /** Bouton « Partager » principal. */
  async function share() {
    if (busy.value) return
    const blob = prepared()
    if (!blob) return
    busy.value = true
    try {
      if (canShareFiles.value && await sheet(blob) === 'done') return
      canShareFiles.value = false // partage de fichiers indisponible (ou jamais disponible) : presse-papiers
      if (!canCopyImage.value) {
        say("Ton navigateur ne peut pas partager l'image directement. Utilise « Télécharger ».", 'error')
      } else if (await writeClipboard(blob)) {
        say("Ton navigateur n'a pas de feuille de partage avec image : l'image est copiée, colle-la dans l'app de ton choix.")
        void toast("Image copiée : colle-la dans l'app de ton choix")
      }
    } finally { busy.value = false }
  }

  /**
   * Bouton d'un réseau à lien web (WhatsApp, Telegram, X, Facebook) : DIRECT, sans feuille de partage du système.
   * L'image est copiée dans le presse-papiers, puis la page du réseau s'ouvre avec le texte et le lien ; l'utilisateur
   * colle l'image. La feuille de partage reste réservée au bouton « Partager » et aux réseaux sans lien web.
   */
  async function shareTo(n: ShareNetwork) {
    if (busy.value) return
    const blob = prepared()
    if (!blob) return
    busy.value = true
    try {
      const net = SHARE_NETWORKS.find((x) => x.id === n)!
      const copied = canCopyImage.value && await writeClipboard(blob)
      openIntent(networkIntentUrl(n, opts.link.value))
      if (copied) {
        say(`Image copiée : ${net.clipboardHint}.`)
        void toast(`Image copiée : ${net.clipboardHint}`)
      } else {
        void toast('Image non copiée : télécharge-la pour la joindre', 'info')
      }
    } finally { busy.value = false }
  }

  return { canShareFiles, canCopyImage, ready: src.ready, busy, status, statusKind, share, shareTo, shareFile, download, copyImage }
}
