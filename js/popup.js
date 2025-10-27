
/* global chrome */

window.addEventListener('DOMContentLoaded', _ => {

  const app = {
    // https://is.gd/wPguEm
    // 360 - 8 * 2 (body margins) - 2 * 2 (textarea paddings) - 1 * 2 (textarea border)
    maxTextareaHeight: '438',
    maxTextareaWidth: '700',
    minTextareaHeight: '16',
    minTextareaWidth: '338',
    textareaHeight: '338',
    textareaWidth: '338',
    sidePanelMode: false,
    currentMode: 'popup',
    currentNoteId: null,
    notes: {},
    showBadge: true
  }

  const textarea = document.querySelector('textarea')
  // Notes tabs
  const notesTabsContainer = document.getElementById('notes-tabs')
  const addNoteButton = document.getElementById('add-note-button')
  const deleteNoteButton = document.getElementById('delete-note-button')
  // Control panel container
  const totalNumberOfCharactersElement = document.getElementById('total-number-of-characters')
  const resetButton = document.getElementById('reset-button')
  const cutButton = document.getElementById('cut-button')
  const copyButton = document.getElementById('copy-button')
  // Footer container
  const lengthOfSelectedTextElement = document.getElementById('length-of-selected-text')
  const notificationElement = document.getElementById('notification')
  // Options
  const optionsLink = document.getElementById('options-link')
  const optionsContainer = document.getElementById('options-container')
  const textareaHeightElement = document.getElementById('textarea-height')
  const textareaWidthElement = document.getElementById('textarea-width')
  const sidePanelModeElement = document.getElementById('side-panel-mode')
  const showBadgeElement = document.getElementById('show-badge')

  chrome.storage.sync.get(storage => {

    let height = app.textareaHeight
    if (storage.textareaHeight) {
      if (storage.textareaHeight < app.minTextareaHeight) {
        height = textareaHeightElement.value = app.minTextareaHeight
        chrome.storage.sync.set({textareaHeight: app.minTextareaHeight})
      } else if (storage.textareaHeight > app.maxTextareaHeight) {
        height = textareaHeightElement.value = app.maxTextareaHeight
          chrome.storage.sync.set({textareaHeight: app.maxTextareaHeight})
      } else {
        height = textareaHeightElement.value = storage.textareaHeight
      }
    }

    let width = app.textareaWidth
    if (storage.currentMode === 'sidePanel') {
      app.maxTextareaWidth = app.textareaWidth
      textarea.style.maxWidth = app.textareaWidth + 'px'
      textareaWidthElement.value = app.textareaWidth
      textareaWidthElement.disabled = true
    } else {
      if (storage.textareaWidth) {
        if (storage.textareaWidth < app.minTextareaWidth) {
          width = textareaWidthElement.value = app.minTextareaWidth
          chrome.storage.sync.set({textareaWidth: app.minTextareaWidth})
        } else if (storage.textareaWidth > app.maxTextareaWidth) {
          width = textareaWidthElement.value = app.maxTextareaWidth
          chrome.storage.sync.set({textareaWidth: app.maxTextareaWidth})
        } else {
          width = textareaWidthElement.value = storage.textareaWidth
        }
      }
    }

    textarea.style.height = height + 'px'
    textarea.style.width = width + 'px'

    // Load notes from storage or migrate old single note
    if (storage.notes) {
      app.notes = storage.notes
      // Add order property to existing notes if missing
      Object.values(app.notes).forEach((note, index) => {
        if (note.order === undefined) {
          note.order = note.created || index
        }
      })
    } else if (storage.note) {
      // Migrate old single note to new multi-note format
      const noteId = 'note_' + Date.now()
      app.notes[noteId] = {
        id: noteId,
        content: storage.note,
        title: 'Note 1',
        created: Date.now(),
        order: 0
      }
      chrome.storage.sync.set({notes: app.notes})
      chrome.storage.sync.remove('note')
    }

    // If no notes exist, create a default note
    if (Object.keys(app.notes).length === 0) {
      const noteId = 'note_' + Date.now()
      app.notes[noteId] = {
        id: noteId,
        content: '',
        title: 'Note 1',
        created: Date.now(),
        order: 0
      }
      chrome.storage.sync.set({notes: app.notes})
    }

    // Load current note ID or use the first note
    if (storage.currentNoteId && app.notes[storage.currentNoteId]) {
      app.currentNoteId = storage.currentNoteId
    } else {
      app.currentNoteId = Object.keys(app.notes)[0]
      chrome.storage.sync.set({currentNoteId: app.currentNoteId})
    }

    // Load badge setting
    if (storage.showBadge !== undefined) {
      app.showBadge = storage.showBadge
    }
    showBadgeElement.checked = app.showBadge

    renderNoteTabs()
    loadCurrentNote()

    sidePanelModeElement.checked = storage.sidePanelMode

  })

  textarea.addEventListener('input', e => {
    totalNumberOfCharactersElement.textContent = e.target.value.length

    if (app.currentNoteId) {
      app.notes[app.currentNoteId].content = e.target.value
      chrome.storage.sync.set({'notes': app.notes})
    }

    updateBadgeText()
  })

  copyButton.addEventListener('click', _ => {
    copyTextToClipboard(textarea.value)
    showNotification('Copied!')
  })

  cutButton.addEventListener('click', _ => {
    copyTextToClipboard(textarea.value)
    clearNote()
  })

  resetButton.addEventListener('click', _ => {
    if (confirm('Your note will be deleted!')) {
      clearNote()
    }
  })

  function copyTextToClipboard(text)
  {
    const textarea = document.createElement('textarea')
    textarea.value = text
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
  }

  function clearNote()
  {
    textarea.value = ''
    totalNumberOfCharactersElement.textContent = '0'
    if (app.currentNoteId) {
      app.notes[app.currentNoteId].content = ''
      chrome.storage.sync.set({notes: app.notes})
    }
    updateBadgeText()
  }

  function showNotification(text)
  {
    notificationElement.textContent = text
    notificationElement.style.visibility = 'visible'
    setTimeout(_ => notificationElement.style.visibility = 'hidden', 1000)
  }

  textarea.addEventListener('selectionchange', _ =>
    lengthOfSelectedTextElement.textContent = '' + document.getSelection().toString().length
  )

  /*
   * ===================================================================================================================
   * MULTIPLE NOTES MANAGEMENT
   * ===================================================================================================================
   */

  function renderNoteTabs() {
    notesTabsContainer.innerHTML = ''
    const sortedNotes = Object.values(app.notes).sort((a, b) => a.order - b.order)

    sortedNotes.forEach((note, index) => {
      const tab = document.createElement('button')
      tab.className = 'note-tab' + (note.id === app.currentNoteId ? ' active' : '')
      tab.textContent = note.title || `Note ${index + 1}`
      tab.title = note.title || `Note ${index + 1}`
      tab.draggable = true
      tab.dataset.noteId = note.id
      tab.addEventListener('click', () => switchToNote(note.id))

      // Drag and drop event listeners
      tab.addEventListener('dragstart', handleDragStart)
      tab.addEventListener('dragover', handleDragOver)
      tab.addEventListener('drop', handleDrop)
      tab.addEventListener('dragend', handleDragEnd)

      notesTabsContainer.appendChild(tab)
    })
  }

  function loadCurrentNote() {
    if (app.currentNoteId && app.notes[app.currentNoteId]) {
      textarea.value = app.notes[app.currentNoteId].content || ''
      totalNumberOfCharactersElement.textContent = '' + textarea.value.length
      lengthOfSelectedTextElement.textContent = '0'
      updateBadgeText()
    }
  }

  function switchToNote(noteId) {
    if (app.notes[noteId]) {
      app.currentNoteId = noteId
      chrome.storage.sync.set({currentNoteId: noteId})
      loadCurrentNote()
      renderNoteTabs()
    }
  }

  function updateBadgeText() {
    if (!app.showBadge) {
      chrome.action.setBadgeText({'text': ''})
      return
    }
    const totalChars = Object.values(app.notes).reduce((sum, note) => sum + note.content.length, 0)
    chrome.action.setBadgeText({'text': totalChars > 0 ? '' + totalChars : ''})
  }

  // Drag and drop handlers
  let draggedElement = null

  function handleDragStart(e) {
    draggedElement = e.target
    e.target.classList.add('dragging')
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/html', e.target.innerHTML)
  }

  function handleDragOver(e) {
    if (e.preventDefault) {
      e.preventDefault()
    }
    e.dataTransfer.dropEffect = 'move'

    const targetTab = e.target.closest('.note-tab')
    if (targetTab && targetTab !== draggedElement) {
      targetTab.classList.add('drag-over')
    }

    return false
  }

  function handleDrop(e) {
    if (e.stopPropagation) {
      e.stopPropagation()
    }

    const targetTab = e.target.closest('.note-tab')
    if (draggedElement && targetTab && draggedElement !== targetTab) {
      const draggedNoteId = draggedElement.dataset.noteId
      const targetNoteId = targetTab.dataset.noteId

      // Reorder notes
      const notesList = Object.values(app.notes).sort((a, b) => a.order - b.order)
      const draggedIndex = notesList.findIndex(n => n.id === draggedNoteId)
      const targetIndex = notesList.findIndex(n => n.id === targetNoteId)

      // Remove dragged note and insert at target position
      const [draggedNote] = notesList.splice(draggedIndex, 1)
      notesList.splice(targetIndex, 0, draggedNote)

      // Update order property for all notes
      notesList.forEach((note, index) => {
        app.notes[note.id].order = index
      })

      chrome.storage.sync.set({notes: app.notes})
      renderNoteTabs()
    }

    return false
  }

  function handleDragEnd(e) {
    e.target.classList.remove('dragging')
    document.querySelectorAll('.note-tab').forEach(tab => {
      tab.classList.remove('drag-over')
    })
  }

  addNoteButton.addEventListener('click', () => {
    const noteCount = Object.keys(app.notes).length
    const noteId = 'note_' + Date.now()
    const maxOrder = Math.max(...Object.values(app.notes).map(n => n.order || 0), -1)
    app.notes[noteId] = {
      id: noteId,
      content: '',
      title: `Note ${noteCount + 1}`,
      created: Date.now(),
      order: maxOrder + 1
    }
    chrome.storage.sync.set({notes: app.notes})
    switchToNote(noteId)
    showNotification('New note created!')
  })

  deleteNoteButton.addEventListener('click', () => {
    if (Object.keys(app.notes).length === 1) {
      showNotification('Cannot delete the last note!')
      return
    }

    if (confirm('Delete this note?')) {
      const noteIds = Object.keys(app.notes)
      const currentIndex = noteIds.indexOf(app.currentNoteId)
      delete app.notes[app.currentNoteId]

      // Switch to another note
      const newNoteId = noteIds[currentIndex + 1] || noteIds[currentIndex - 1]
      app.currentNoteId = newNoteId

      chrome.storage.sync.set({notes: app.notes, currentNoteId: app.currentNoteId})
      loadCurrentNote()
      renderNoteTabs()
      showNotification('Note deleted!')
    }
  })

  /*
   * ===================================================================================================================
   * OPTIONS
   * ===================================================================================================================
   */

  const showOptionText = 'Show options'
  const hideOptionText = 'Hide options'
  optionsLink.textContent = showOptionText
  optionsLink.addEventListener('click', e => {
    e.preventDefault()
    if (optionsContainer.classList.toggle('hidden')) {
      optionsLink.textContent = showOptionText
    } else {
      optionsLink.textContent = hideOptionText
    }
  })

  chrome.storage.local.get(null, storage => {
    if (storage.openOptions) {
      optionsLink.click()
      chrome.storage.local.set({openOptions: false})
    }
  })

  textareaHeightElement.addEventListener('input', e => {
    textarea.style.height = e.target.value + 'px'
    chrome.storage.sync.set({textareaHeight: e.target.value})
  })

  textareaWidthElement.addEventListener('input', e => {
    textarea.style.width = e.target.value + 'px'
    chrome.storage.sync.set({textareaWidth: e.target.value})
  })

  sidePanelModeElement.addEventListener('change', e => {
    chrome.storage.local.set({openOptions: true})
    chrome.storage.sync.set({sidePanelMode: e.target.checked})
    if (e.target.checked) {
      chrome.storage.sync.set({currentMode: 'sidePanel'})
      close()
      chrome.tabs.query({active: true, currentWindow: true}, tabs => chrome.sidePanel.open({tabId: tabs[0].id}))
      chrome.sidePanel.setPanelBehavior({openPanelOnActionClick: true})
    } else {
      chrome.storage.sync.set({currentMode: 'popup'})
      close()
      chrome.sidePanel.setPanelBehavior({openPanelOnActionClick: false})
      chrome.action.openPopup()
    }
  })

  showBadgeElement.addEventListener('change', e => {
    app.showBadge = e.target.checked
    chrome.storage.sync.set({showBadge: e.target.checked})
    updateBadgeText()
    showNotification(e.target.checked ? 'Badge enabled!' : 'Badge disabled!')
  })

})
