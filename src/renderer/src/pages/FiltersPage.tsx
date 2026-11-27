import type { FilterSettings } from '@shared/types'
import { Icon } from '@renderer/components/Icon'
import { SectionHeading, Toggle, TokenListEditor } from '@renderer/components/Controls'

interface FiltersPageProps {
  filters: FilterSettings
  onSave: (patch: Partial<FilterSettings>) => Promise<boolean>
}

export function FiltersPage({ filters, onSave }: FiltersPageProps): React.JSX.Element {
  return (
    <div className="page-stack">
      <SectionHeading
        eyebrow="Contenido"
        title="Filtros"
        description="Decide qué mensajes se leen en voz alta, cómo se limpian y qué usuarios tienen prioridad."
      />

      <section className="filters-layout">
        <article className="card filter-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Exclusiones</span>
              <h3>Usuarios y palabras</h3>
            </div>
            <span className="metric-icon metric-icon-violet">
              <Icon name="filter" size={20} />
            </span>
          </div>

          <div className="field-group filter-editor-group">
            <label>Usuarios ignorados</label>
            <p>Sus mensajes se descartan antes de entrar en la cola de voz.</p>
            <TokenListEditor
              addLabel="Añadir"
              emptyLabel="No hay usuarios ignorados."
              onChange={(ignoredUsers) => onSave({ ignoredUsers })}
              placeholder="Nombre de usuario"
              values={filters.ignoredUsers}
            />
          </div>

          <div className="field-group filter-editor-group">
            <label>Palabras bloqueadas</label>
            <p>Si un mensaje contiene cualquiera de estos términos, no se pronuncia.</p>
            <TokenListEditor
              addLabel="Añadir"
              emptyLabel="No hay palabras bloqueadas."
              onChange={(blockedWords) => onSave({ blockedWords })}
              placeholder="Término o frase"
              values={filters.blockedWords}
            />
          </div>

          <div className="field-group filter-editor-group">
            <label>Usuarios prioritarios</label>
            <p>Su mensaje se coloca por delante de los mensajes normales pendientes.</p>
            <TokenListEditor
              addLabel="Añadir"
              emptyLabel="No hay usuarios prioritarios."
              onChange={(priorityUsers) => onSave({ priorityUsers })}
              placeholder="Nombre de usuario"
              values={filters.priorityUsers}
            />
          </div>
        </article>

        <article className="card filter-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Contenido hablado</span>
              <h3>Límites y normalización</h3>
            </div>
            <span className="metric-icon metric-icon-cyan">
              <Icon name="chat" size={20} />
            </span>
          </div>

          <div className="slider-group">
            <div className="field-label-row">
              <label htmlFor="max-input-length">Longitud máxima de entrada</label>
              <output>{filters.maxInputLength} caracteres</output>
            </div>
            <input
              id="max-input-length"
              max="500"
              min="20"
              onChange={(event) => void onSave({ maxInputLength: Number(event.currentTarget.value) })}
              step="10"
              type="range"
              value={filters.maxInputLength}
            />
            <div className="range-scale">
              <span>20</span>
              <span>250</span>
              <span>500</span>
            </div>
          </div>

          <div className="slider-group">
            <div className="field-label-row">
              <label htmlFor="max-speech-length">Longitud máxima de lectura</label>
              <output>{filters.maxSpeechLength} caracteres</output>
            </div>
            <input
              id="max-speech-length"
              max="1000"
              min="20"
              onChange={(event) => void onSave({ maxSpeechLength: Number(event.currentTarget.value) })}
              step="10"
              type="range"
              value={filters.maxSpeechLength}
            />
            <div className="range-scale">
              <span>20</span>
              <span>500</span>
              <span>1000</span>
            </div>
          </div>

          <div className="settings-list">
            <Toggle
              checked={filters.readLinks}
              description="Pronuncia enlaces completos; al desactivarlos se omiten del texto hablado."
              label="Leer enlaces"
              onChange={(readLinks) => onSave({ readLinks })}
            />
            <Toggle
              checked={filters.readEmojis}
              description="Conserva los emojis y convierte los emotes de Kick en texto legible."
              label="Leer emojis y emotes"
              onChange={(readEmojis) => onSave({ readEmojis })}
            />
            <Toggle
              checked={filters.avoidRepeatedMessages}
              description="Evita repetir el mismo mensaje durante la ventana de tiempo indicada."
              label="Evitar mensajes repetidos"
              onChange={(avoidRepeatedMessages) => onSave({ avoidRepeatedMessages })}
            />
          </div>

          <div className="slider-group conditional-setting">
            <div className="field-label-row">
              <label htmlFor="duplicate-window">Ventana anti-repetidos</label>
              <output>{filters.duplicateWindowSeconds} s</output>
            </div>
            <input
              disabled={!filters.avoidRepeatedMessages}
              id="duplicate-window"
              max="600"
              min="1"
              onChange={(event) =>
                void onSave({ duplicateWindowSeconds: Number(event.currentTarget.value) })
              }
              step="1"
              type="range"
              value={filters.duplicateWindowSeconds}
            />
            <div className="range-scale">
              <span>1 segundo</span>
              <span>5 minutos</span>
              <span>10 minutos</span>
            </div>
          </div>
        </article>
      </section>

      <article className="card filter-summary">
        <span className="metric-icon metric-icon-emerald">
          <Icon name="check" size={20} />
        </span>
        <div>
          <h3>Los cambios se aplican automáticamente</h3>
          <p>
            Los filtros pertenecen al proceso principal, por lo que se aplican a los mensajes
            nuevos en cuanto terminas de editarlos.
          </p>
        </div>
        <div className="summary-pills">
          <span>{filters.ignoredUsers.length} ignorados</span>
          <span>{filters.blockedWords.length} bloqueadas</span>
          <span>{filters.priorityUsers.length} prioritarios</span>
        </div>
      </article>
    </div>
  )
}
