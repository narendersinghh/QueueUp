import { create } from 'zustand';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import { useShallow } from 'zustand/react/shallow';
import React, {
  createContext,
  FC,
  memo,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { Button } from '@gitroom/react/form/button';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useHotkeys } from 'react-hotkeys-hook';
import clsx from 'clsx';
import { EventEmitter } from 'events';

interface OpenModalInterface {
  title?: any;
  closeOnClickOutside?: boolean;
  removeLayout?: boolean;
  fullScreen?: boolean;
  top?: string | number;
  closeOnEscape?: boolean;
  withCloseButton?: boolean;
  destructive?: boolean;
  onClose?: () => void;
  children: ReactNode | ((close: () => void) => ReactNode);
  classNames?: {
    modal?: string;
  };
  size?: string | number;
  maxSize?: string | number;
  height?: string | number;
  id?: string;
}

interface ModalManagerStoreInterface {
  closeById(id: string): void;
  openModal(params: OpenModalInterface): void;
  closeAll(): void;
}

interface State extends ModalManagerStoreInterface {
  modalManager: Array<{ id: string } & OpenModalInterface>;
}

const useModalStore = create<State>((set) => ({
  modalManager: [],
  openModal: (params) => {
    const newId = params.id || makeId(20);
    set((state) => ({
      modalManager: [
        ...state.modalManager,
        ...(!state.modalManager.some((p) => p.id === newId)
          ? [{ id: newId, ...params }]
          : []),
      ],
    }));
  },
  closeById: (id) =>
    set((state) => ({
      modalManager: state.modalManager.filter((modal) => modal.id !== id),
    })),
  // without the onClose of the modals: several close before they give their
  // answer, onClose would answer "cancelled" first
  closeAll: () => set({ modalManager: [] }),
}));

// keyboard shortcuts of a page stay quiet while a modal is over it
export const isModalOpen = () =>
  useModalStore.getState().modalManager.length > 0;

const CurrentModalContext = createContext({ id: '' });

// closing asks only while the content of the modal has something to lose
const UnsavedContext = createContext<{ current: () => boolean }>({
  current: () => false,
});

export const useAskBeforeClose = (unsaved: () => boolean) => {
  const ref = useContext(UnsavedContext);
  useEffect(() => {
    ref.current = unsaved;
    return () => {
      ref.current = () => false;
    };
  });
};

// for a form: the values it can lose, compared with the ones it opened with
export const useUnsavedChanges = (values: unknown) => {
  const now = JSON.stringify(values);
  const started = useRef(now);
  useAskBeforeClose(() => now !== started.current);
  return now !== started.current;
};

interface ModalManagerInterface extends ModalManagerStoreInterface {
  closeCurrent(): void;
}

export const useModals = () => {
  const { closeAll, openModal, closeById } = useModalStore(
    useShallow((state) => ({
      openModal: state.openModal,
      closeById: state.closeById,
      closeAll: state.closeAll,
    }))
  );

  const modalContext = useContext(CurrentModalContext);

  return {
    openModal,
    closeAll,
    closeById,
    closeCurrent: () => {
      if (modalContext.id) {
        closeById(modalContext.id);
      }
    },
  } satisfies ModalManagerInterface;
};

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]',
]
  // the Tab key skips these
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(', ');

// the keyboard starts in the modal, stays in it, and goes back to where it was
const useModalFocus = () => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    // a field of the modal can have the focus already (autoFocus)
    if (!ref.current?.contains(previous)) {
      ref.current?.focus({ preventScroll: true });
    }
    return () => {
      previous?.focus?.({ preventScroll: true });
    };
  }, []);
  const onKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    // not for the popups a modal opens outside of itself
    if (
      e.key !== 'Tab' ||
      e.defaultPrevented ||
      !e.currentTarget.contains(e.target as Node)
    ) {
      return;
    }
    const fields = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)
    ).filter((p) => p.getClientRects().length);
    const first = fields[0];
    const last = fields[fields.length - 1];
    if (!first) {
      e.preventDefault();
    } else if (e.shiftKey && (e.target === first || e.target === e.currentTarget)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && e.target === last) {
      e.preventDefault();
      first.focus();
    }
  }, []);
  return { ref, onKeyDown };
};

// a field with text in it: Escape leaves the field first, so nothing typed is
// lost at once
const isFilledField = (target: EventTarget | null) =>
  (target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLInputElement &&
      !/^(checkbox|radio|button|submit|range|color|file)$/.test(target.type))) &&
  !target.readOnly &&
  !!target.value;

export const Component: FC<{
  closeModal: (id: string) => void;
  zIndex: number;
  isLast: boolean;
  modal: { id: string } & OpenModalInterface;
}> = memo(({ isLast, modal, closeModal, zIndex }) => {
  const decision = useDecisionModal();
  const t = useT();
  const dialog = useModalFocus();
  const unsaved = useRef(() => false);
  // a click that starts in the modal and ends next to it (selecting the text of
  // a field) does not close it
  const pressedOutside = useRef(false);
  const closeModalFunction = useCallback(async () => {
    if (
      unsaved.current() &&
      !(await decision.open({
        title: t('close_unsaved_title', 'Close without saving?'),
        description: t(
          'close_editor_question',
          'Changes you did not save will be lost.'
        ),
        approveLabel: t('close_without_saving', 'Close without saving'),
        cancelLabel: t('keep_editing', 'Keep editing'),
        destructive: true,
      }))
    ) {
      return;
    }
    modal?.onClose?.();
    closeModal(modal.id);
  }, [modal.id, closeModal, t]);

  const RenderComponent = useMemo(() => {
    return typeof modal.children === 'function'
      ? modal.children(closeModalFunction)
      : modal.children;
  }, [modal, closeModalFunction]);

  useHotkeys(
    'Escape',
    (e) => {
      if (!isLast || e.isComposing) {
        return;
      }
      if (isFilledField(e.target)) {
        dialog.ref.current?.focus({ preventScroll: true });
        return;
      }
      closeModalFunction();
    },
    { enableOnFormTags: true },
    [isLast, closeModalFunction]
  );

  if (modal.removeLayout) {
    return (
      <div
        {...dialog}
        role="dialog"
        aria-modal={isLast}
        aria-label={typeof modal.title === 'string' ? modal.title : undefined}
        tabIndex={-1}
        style={{ zIndex }}
        className={clsx(
          'outline-none focus-visible:!outline-none',
          !modal.fullScreen
            ? 'pb-[50px] min-w-full min-h-full'
            : 'w-full h-full mobile:block',
          'fixed flex left-0 top-0 bg-popup transition-all animate-fadeIn overflow-y-auto text-newTextColor',
          !isLast && '!overflow-hidden'
        )}
      >
        <div
          className={clsx(
            modal.fullScreen && 'flex mobile:min-h-full',
            'relative flex-1 mobile:min-w-0'
          )}
        >
          <div
            className={clsx(
              modal.fullScreen
                ? 'flex flex-1 mobile:min-w-0'
                : 'absolute top-0 left-0 min-w-full min-h-full'
            )}
          >
            <div
              className={clsx(
                modal.fullScreen
                  ? 'w-full h-full flex-1 mobile:min-w-0 mobile:h-auto'
                  : 'mx-auto py-[48px] mobile:max-w-[100vw] mobile:py-[16px]'
              )}
              {...(modal.size && { style: { width: modal.size } })}
            >
              <UnsavedContext.Provider value={unsaved}>
                {typeof modal.children === 'function'
                  ? modal.children(closeModalFunction)
                  : modal.children}
              </UnsavedContext.Provider>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <CurrentModalContext.Provider value={{ id: modal.id }}>
      <div
        onMouseDown={(e) => {
          pressedOutside.current = !dialog.ref.current?.contains(
            e.target as Node
          );
        }}
        onClick={() => pressedOutside.current && closeModalFunction()}
        style={{ zIndex }}
        className={clsx(
          'fixed flex left-0 top-0 min-w-full min-h-full bg-popup transition-all animate-fadeIn overflow-y-auto text-newTextColor',
          !modal.fullScreen && 'pb-[50px]'
        )}
      >
        <div className="relative flex-1">
          <div
            style={
              modal.top
                ? { paddingTop: modal.top, paddingBottom: modal.top }
                : {}
            }
            className={clsx(
              'absolute min-w-full mobile:w-full',
              !modal.fullScreen
                ? modal.top
                  ? ''
                  : 'min-h-full pt-[100px] pb-[100px] mobile:pt-[24px] mobile:pb-[24px] mobile:px-[8px]'
                : 'h-screen mobile:h-dvh',
              modal.size && modal.height
                ? 'flex justify-center items-center'
                : 'top-0 left-0'
            )}
          >
            <div
              {...dialog}
              role="dialog"
              aria-modal={isLast}
              aria-label={
                typeof modal.title === 'string' ? modal.title : undefined
              }
              tabIndex={-1}
              className={clsx(
                'outline-none focus-visible:!outline-none',
                !modal.removeLayout &&
                  'gap-[20px] p-[24px] mobile:gap-[16px] mobile:p-[16px]',
                'bg-newBgColorInner mx-auto flex flex-col w-fit rounded-[16px] relative mobile:!max-w-full border shadow-[0_24px_48px_-12px_rgba(16,24,40,0.28)]',
                modal.destructive ? 'border-red-500/40' : 'border-newBorder',
                modal.size ? '' : 'min-w-[600px] mobile:min-w-0 mobile:w-full',
                modal.fullScreen && 'h-full'
              )}
              {...((!!modal.size || !!modal.height || !!modal.maxSize) && {
                style: {
                  ...(modal.size ? { width: modal.size } : {}),
                  ...(modal.height ? { height: modal.height } : {}),
                  ...(modal.maxSize ? { maxWidth: modal.maxSize } : {}),
                },
              })}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center min-h-[24px]">
                <div className="font-heading text-[18px] leading-[24px] font-[600] flex-1 pe-[40px]">
                  {modal.title}
                </div>
                {typeof modal.withCloseButton === 'undefined' ||
                modal.withCloseButton ? (
                  <div className="cursor-pointer">
                    <button
                      aria-label="Close"
                      className="outline-none absolute end-[16px] top-[16px] mobile:end-[10px] mobile:top-[10px] w-[32px] h-[32px] rounded-[8px] flex items-center justify-center text-textItemBlur hover:text-newTextColor hover:bg-boxHover focus-visible:ring-2 focus-visible:ring-btnPrimary transition-colors cursor-pointer z-[1]"
                      type="button"
                      onClick={closeModalFunction}
                    >
                      <svg
                        viewBox="0 0 15 15"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        aria-hidden="true"
                      >
                        <path
                          d="M11.7816 4.03157C12.0062 3.80702 12.0062 3.44295 11.7816 3.2184C11.5571 2.99385 11.193 2.99385 10.9685 3.2184L7.50005 6.68682L4.03164 3.2184C3.80708 2.99385 3.44301 2.99385 3.21846 3.2184C2.99391 3.44295 2.99391 3.80702 3.21846 4.03157L6.68688 7.49999L3.21846 10.9684C2.99391 11.193 2.99391 11.557 3.21846 11.7816C3.44301 12.0061 3.80708 12.0061 4.03164 11.7816L7.50005 8.31316L10.9685 11.7816C11.193 12.0061 11.5571 12.0061 11.7816 11.7816C12.0062 11.557 12.0062 11.193 11.7816 10.9684L8.31322 7.49999L11.7816 4.03157Z"
                          fill="currentColor"
                          fillRule="evenodd"
                          clipRule="evenodd"
                        ></path>
                      </svg>
                    </button>
                  </div>
                ) : null}
              </div>
              <div
                className={clsx(
                  'whitespace-pre-line',
                  !!modal.height && !!modal.size && 'flex flex-1 flex-col'
                )}
              >
                <UnsavedContext.Provider value={unsaved}>
                  {RenderComponent}
                </UnsavedContext.Provider>
              </div>
            </div>
          </div>
        </div>
      </div>
    </CurrentModalContext.Provider>
  );
});

export const ModalManagerInner: FC = () => {
  const { closeModal, modalManager } = useModalStore(
    useShallow((state) => ({
      closeModal: state.closeById,
      modalManager: state.modalManager,
    }))
  );

  useEffect(() => {
    if (modalManager.length > 0) {
      document.querySelector('body')?.classList.add('overflow-hidden');
      Array.from(document.querySelectorAll('.blurMe') || []).map((p) =>
        p.classList.add('blur-xs', 'pointer-events-none')
      );
    } else {
      document.querySelector('body')?.classList.remove('overflow-hidden');
      Array.from(document.querySelectorAll('.blurMe') || []).map((p) =>
        p.classList.remove('blur-xs', 'pointer-events-none')
      );
    }
  }, [modalManager]);

  if (modalManager.length === 0) {
    return null;
  }

  return (
    <>
      <style>{`body, html { overflow: hidden !important; }`}</style>
      {modalManager.map((modal, index) => (
        <Component
          isLast={modalManager.length - 1 === index}
          key={modal.id}
          modal={modal}
          zIndex={200 + index}
          closeModal={closeModal}
        />
      ))}
    </>
  );
};
export const ModalManager: FC<{ children: ReactNode }> = ({ children }) => {
  return (
    <div>
      <ModalManagerEmitter />
      <ModalManagerInner />
      <div className="transition-all w-full">{children}</div>
    </div>
  );
};

const emitter = new EventEmitter();
export const showModalEmitter = (params: ModalManagerInterface) => {
  emitter.emit('show', params);
};

export const ModalManagerEmitter: FC = () => {
  const { showModal } = useModalStore(
    useShallow((state) => ({
      showModal: state.openModal,
    }))
  );

  useEffect(() => {
    emitter.on('show', (params: OpenModalInterface) => {
      showModal(params);
    });

    return () => {
      emitter.removeAllListeners('show');
    };
  }, []);
  return null;
};

export const DecisionModal: FC<{
  description: string;
  approveLabel: string;
  cancelLabel: string;
  onlyApprove: boolean;
  destructive?: boolean;
  resolution: (value: boolean) => void;
}> = ({
  description,
  cancelLabel,
  approveLabel,
  resolution,
  onlyApprove,
  destructive,
}) => {
  const { closeCurrent } = useModals();
  return (
    <div className="flex flex-col">
      <div className="max-w-[520px] text-[14px] leading-[21px] text-textItemBlur">
        {description}
      </div>
      <div className="flex justify-end gap-[8px] mt-[24px] mobile:flex-col-reverse">
        {!onlyApprove && (
          <Button
            secondary={true}
            onClick={() => {
              resolution(false);
              closeCurrent();
            }}
          >
            {cancelLabel}
          </Button>
        )}
        <Button
          className={destructive ? '!bg-red-600 !shadow-none' : undefined}
          onClick={() => {
            resolution(true);
            closeCurrent();
          }}
        >
          {approveLabel}
        </Button>
      </div>
    </div>
  );
};

export const decisionModalEmitter = new EventEmitter();

export const areYouSure = ({
  title = 'Are you sure?',
  description = '' as any,
  approveLabel = 'Yes',
  cancelLabel = 'No',
  destructive = false,
} = {}): Promise<boolean> => {
  return new Promise<boolean>((newRes) => {
    decisionModalEmitter.emit('open', {
      title,
      description,
      approveLabel,
      cancelLabel,
      destructive,
      newRes,
    });
  });
};

export const DecisionEverywhere: FC = () => {
  const decision = useDecisionModal();
  useEffect(() => {
    decisionModalEmitter.on('open', decision.open);
    return () => {
      decisionModalEmitter.off('open', decision.open);
    };
  }, []);
  return null;
};

export const useDecisionModal = () => {
  const modals = useModals();
  const open = useCallback(
    ({
      title = 'Are you sure?',
      description = '' as any,
      onlyApprove = false,
      approveLabel = 'Yes',
      cancelLabel = 'No',
      destructive = false,
      newRes = undefined as any,
    } = {}) => {
      return new Promise<boolean>((res) => {
        modals.openModal({
          title,
          destructive,
          // Escape or a click next to it is a no
          onClose: () => (newRes ? newRes(false) : res(false)),
          children: (
            <DecisionModal
              onlyApprove={onlyApprove}
              destructive={destructive}
              resolution={(value) => (newRes ? newRes(value) : res(value))}
              description={description}
              approveLabel={approveLabel}
              cancelLabel={cancelLabel}
            />
          ),
        });
      });
    },
    [modals]
  );

  return { open };
};
