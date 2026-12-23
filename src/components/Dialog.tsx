import { useRef, type ReactNode } from 'react'
import { useDialog } from '@/hooks/useDialog'

interface DialogProps {
  /** Name announced by screen readers. */
  label: string
  onClose: () => void
  children: ReactNode
  className: string
  overlayClassName?: string
  role?: 'dialog' | 'alertdialog'
  testId?: string
}

/** Backdrop and panel shared by every modal window. */
export function Dialog({
  label,
  onClose,
  children,
  className,
  overlayClassName = 'z-50 items-center bg-black/50 p-3 sm:p-4',
  role = 'dialog',
  testId,
}: DialogProps) {
  const panelRef = useDialog(onClose)
  const pressedBackdropRef = useRef(false)

  return (
    <div
      data-testid={testId}
      onPointerDown={(e) => {
        pressedBackdropRef.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        // Selecting text and letting go outside the panel also ends in a click on the backdrop.
        if (e.target === e.currentTarget && pressedBackdropRef.current) onClose()
      }}
      className={`fixed inset-0 flex justify-center backdrop-blur-sm ${overlayClassName}`}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`focus:outline-none ${className}`}
      >
        {children}
      </div>
    </div>
  )
}
