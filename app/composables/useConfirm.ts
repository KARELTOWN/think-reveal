export interface ConfirmOptions {
  title: string
  text?: string
  icon?: 'warning' | 'question' | 'info'
  /** Libellé du bouton de confirmation (défaut : « Confirmer »). */
  confirmText?: string
  cancelText?: string
  /** Action destructrice : bouton de confirmation rouge, focus sur « Annuler ». */
  danger?: boolean
}

/**
 * Boîtes de confirmation et petits toasts SweetAlert2 aux couleurs de l'app.
 * SweetAlert2 est chargé à la demande (import dynamique), uniquement côté client.
 */
export function useConfirm() {
  const reducedMotion = () => import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const load = async () => (await import('sweetalert2')).default

  async function confirm(opts: ConfirmOptions): Promise<boolean> {
    if (import.meta.server) return false
    const Swal = await load()
    const still = reducedMotion()
    const res = await Swal.fire({
      title: opts.title,
      text: opts.text,
      icon: opts.icon ?? (opts.danger ? 'warning' : 'question'),
      showCancelButton: true,
      confirmButtonText: opts.confirmText ?? 'Confirmer',
      cancelButtonText: opts.cancelText ?? 'Annuler',
      reverseButtons: true,
      buttonsStyling: false,
      focusCancel: !!opts.danger,
      returnFocus: true,
      allowEscapeKey: true,
      allowOutsideClick: true,
      heightAuto: false,
      width: 'min(92vw, 420px)',
      customClass: {
        popup: 'thr-swal',
        title: 'thr-swal-title',
        htmlContainer: 'thr-swal-text',
        actions: 'thr-swal-actions',
        confirmButton: `thr-swal-btn ${opts.danger ? 'thr-swal-danger' : 'thr-swal-confirm'}`,
        cancelButton: 'thr-swal-btn thr-swal-cancel',
      },
      ...(still ? { showClass: { popup: '', backdrop: '' }, hideClass: { popup: '', backdrop: '' } } : {}),
    })
    return res.isConfirmed
  }

  /** Petit toast non bloquant (annoncé aux lecteurs d'écran : role="status"). */
  async function toast(message: string, icon: 'success' | 'info' | 'error' = 'success') {
    if (import.meta.server) return
    const Swal = await load()
    const still = reducedMotion()
    await Swal.fire({
      toast: true,
      position: 'top',
      icon,
      title: message,
      showConfirmButton: false,
      timer: 3200,
      timerProgressBar: !still,
      customClass: { popup: 'thr-swal thr-swal-toast' },
      ...(still ? { showClass: { popup: '' }, hideClass: { popup: '' } } : {}),
    })
  }

  return { confirm, toast }
}
