/**
 * MindMap Application
 * Main application logic using jQuery
 */

$(document).ready(function() {
    // Application state
    let currentProject = null;
    let mindmap = null;
    let isDirty = false;

    // Initialize the mind map renderer
    function initMindMap() {
        mindmap = new MindMapRenderer('mindmap-container', {
            nodeWidth: 180,
            nodeHeight: 50,
            horizontalSpacing: 280,
            verticalSpacing: 90
        });

        // Event handlers
        mindmap.onNodeClick = handleNodeClick;
        mindmap.onNodeRightClick = handleNodeRightClick;
        mindmap.onNodeDoubleClick = handleNodeDoubleClick;
        mindmap.onNodeDeselect = handleNodeDeselect;
        mindmap.onZoomChange = handleZoomChange;
    }

    // Page Navigation
    function showPage(pageId) {
        $('.page').removeClass('active');
        $(`#${pageId}`).addClass('active');
    }

    // Modal handling
    function showModal(modalId) {
        $(`#${modalId}`).addClass('active');
    }

    function hideModal(modalId) {
        $(`#${modalId}`).removeClass('active');
    }

    function hideAllModals() {
        $('.modal').removeClass('active');
    }

    // Toast notifications
    function showToast(message, type = 'info') {
        const toast = $(`<div class="toast ${type}">${message}</div>`);
        $('#toast-container').append(toast);

        setTimeout(() => {
            toast.fadeOut(300, function() {
                $(this).remove();
            });
        }, 3000);
    }

    // Format date for display
    function formatDate(isoString) {
        if (!isoString) return '';
        const date = new Date(isoString);
        return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
    }

    // Load project list
    function loadProjectList() {
        $('#project-list').html('<p class="loading">Loading projects...</p>');

        $.get('/api/projects')
            .done(function(response) {
                const projects = response.projects;

                if (projects.length === 0) {
                    $('#project-list').html('<p class="empty-message">No projects found. Create a new one!</p>');
                    return;
                }

                let html = '';
                projects.forEach(project => {
                    html += `
                        <div class="project-item" data-name="${project.filename}">
                            <div>
                                <div class="project-item-name">${project.name}</div>
                                <div class="project-item-date">Modified: ${formatDate(project.modified)}</div>
                            </div>
                            <button class="project-item-delete" data-name="${project.filename}" title="Delete project">
                                &#128465;
                            </button>
                        </div>
                    `;
                });

                $('#project-list').html(html);
            })
            .fail(function() {
                $('#project-list').html('<p class="empty-message">Failed to load projects.</p>');
                showToast('Failed to load projects', 'error');
            });
    }

    // Create new project
    function createProject(name) {
        $.ajax({
            url: '/api/projects',
            method: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({ name: name })
        })
        .done(function(response) {
            currentProject = response.project;
            hideAllModals();
            openEditor();
            showToast('Project created successfully', 'success');
        })
        .fail(function(xhr) {
            const error = xhr.responseJSON?.error || 'Failed to create project';
            showToast(error, 'error');
        });
    }

    // Load project
    function loadProject(projectName) {
        $.get(`/api/projects/${encodeURIComponent(projectName)}`)
            .done(function(response) {
                currentProject = response.project;
                hideAllModals();
                openEditor();
                showToast('Project loaded', 'success');
            })
            .fail(function() {
                showToast('Failed to load project', 'error');
            });
    }

    // Save project
    function saveProject() {
        if (!currentProject) return;

        // Update the root data from mindmap
        currentProject.root = mindmap.getData();

        const projectName = currentProject.name.replace(/ /g, '_');

        $.ajax({
            url: `/api/projects/${encodeURIComponent(projectName)}`,
            method: 'PUT',
            contentType: 'application/json',
            data: JSON.stringify(currentProject)
        })
        .done(function() {
            isDirty = false;
            showToast('Project saved', 'success');
        })
        .fail(function() {
            showToast('Failed to save project', 'error');
        });
    }

    // Delete project
    function deleteProject(projectName) {
        if (!confirm('Are you sure you want to delete this project?')) {
            return;
        }

        $.ajax({
            url: `/api/projects/${encodeURIComponent(projectName)}`,
            method: 'DELETE'
        })
        .done(function() {
            loadProjectList();
            showToast('Project deleted', 'success');
        })
        .fail(function() {
            showToast('Failed to delete project', 'error');
        });
    }

    // Open editor with current project
    function openEditor() {
        if (!currentProject) return;

        $('#project-title').text(currentProject.name);
        showPage('editor-page');

        // Initialize mindmap if not already done
        if (!mindmap) {
            initMindMap();
        }

        // Load data into mindmap
        mindmap.setData(currentProject.root);
        isDirty = false;
    }

    // Close editor and go back to landing
    function closeEditor() {
        if (isDirty) {
            if (!confirm('You have unsaved changes. Are you sure you want to leave?')) {
                return;
            }
        }

        currentProject = null;
        closeDetailsPanel();
        showPage('landing-page');
    }

    // Mark as dirty (unsaved changes)
    function markDirty() {
        isDirty = true;
    }

    // Node event handlers
    function handleNodeClick(node) {
        openDetailsPanel(node);
    }

    function handleNodeRightClick(event, node) {
        showContextMenu(event.pageX, event.pageY, node);
    }

    function handleNodeDoubleClick(node) {
        openDetailsPanel(node);
        $('#node-label').focus().select();
    }

    function handleNodeDeselect() {
        closeDetailsPanel();
    }

    function handleZoomChange(zoomPercent) {
        $('#zoom-level').text(zoomPercent + '%');
    }

    // Details panel
    function openDetailsPanel(node) {
        $('#panel-node-title').text(node.data.label || 'Node Details');
        $('#node-label').val(node.data.label || '');
        $('#node-details').val(node.data.details || '');
        $('#details-panel').addClass('open');
    }

    function closeDetailsPanel() {
        $('#details-panel').removeClass('open');
    }

    function applyNodeChanges() {
        const selected = mindmap.getSelectedNode();
        if (!selected) return;

        const newLabel = $('#node-label').val().trim();
        const newDetails = $('#node-details').val();

        if (!newLabel) {
            showToast('Label cannot be empty', 'error');
            return;
        }

        mindmap.updateNodeData(selected.data.id, {
            label: newLabel,
            details: newDetails
        });

        $('#panel-node-title').text(newLabel);
        markDirty();
        showToast('Changes applied', 'success');
    }

    // Context menu
    function showContextMenu(x, y, node) {
        const menu = $('#context-menu');

        // Adjust position if menu would go off screen
        const menuWidth = 160;
        const menuHeight = 120;

        if (x + menuWidth > window.innerWidth) {
            x = window.innerWidth - menuWidth - 10;
        }
        if (y + menuHeight > window.innerHeight) {
            y = window.innerHeight - menuHeight - 10;
        }

        menu.css({
            left: x + 'px',
            top: y + 'px'
        }).addClass('active');

        // Disable delete for root node
        if (node.depth === 0) {
            $('#ctx-delete').css('opacity', '0.5').css('pointer-events', 'none');
        } else {
            $('#ctx-delete').css('opacity', '1').css('pointer-events', 'auto');
        }
    }

    function hideContextMenu() {
        $('#context-menu').removeClass('active');
    }

    // Add child node
    function addChildNode() {
        const selected = mindmap.getSelectedNode();
        if (!selected) {
            showToast('Please select a node first', 'error');
            return;
        }

        const newNode = mindmap.addChildToSelected('New Node');
        if (newNode) {
            markDirty();
            showToast('Node added', 'success');
        }
    }

    // Delete selected node
    function deleteSelectedNode() {
        const selected = mindmap.getSelectedNode();
        if (!selected) {
            showToast('Please select a node first', 'error');
            return;
        }

        if (selected.depth === 0) {
            showToast('Cannot delete root node', 'error');
            return;
        }

        if (confirm('Delete this node and all its children?')) {
            if (mindmap.deleteSelected()) {
                closeDetailsPanel();
                markDirty();
                showToast('Node deleted', 'success');
            }
        }
    }

    // ==================== Event Bindings ====================

    // Landing page buttons
    $('#btn-new').on('click', function() {
        $('#new-project-name').val('');
        showModal('modal-new');
        setTimeout(() => $('#new-project-name').focus(), 100);
    });

    $('#btn-load').on('click', function() {
        loadProjectList();
        showModal('modal-load');
    });

    // Modal close buttons
    $('.modal-close, .modal-cancel').on('click', function() {
        hideAllModals();
    });

    // Close modal on backdrop click
    $('.modal').on('click', function(e) {
        if (e.target === this) {
            hideAllModals();
        }
    });

    // Create project
    $('#btn-create-project').on('click', function() {
        const name = $('#new-project-name').val().trim();
        if (!name) {
            showToast('Please enter a project name', 'error');
            return;
        }
        createProject(name);
    });

    // Enter key in project name input
    $('#new-project-name').on('keypress', function(e) {
        if (e.which === 13) {
            $('#btn-create-project').click();
        }
    });

    // Load project from list
    $(document).on('click', '.project-item', function(e) {
        if ($(e.target).hasClass('project-item-delete')) return;
        const name = $(this).data('name');
        loadProject(name);
    });

    // Delete project from list
    $(document).on('click', '.project-item-delete', function(e) {
        e.stopPropagation();
        const name = $(this).data('name');
        deleteProject(name);
    });

    // Editor header buttons
    $('#btn-back').on('click', closeEditor);
    $('#btn-save').on('click', saveProject);
    $('#btn-add-child').on('click', addChildNode);
    $('#btn-delete-node').on('click', deleteSelectedNode);

    // Zoom controls
    $('#btn-zoom-in').on('click', function() {
        if (mindmap) mindmap.zoomIn();
    });

    $('#btn-zoom-out').on('click', function() {
        if (mindmap) mindmap.zoomOut();
    });

    $('#btn-zoom-reset').on('click', function() {
        if (mindmap) mindmap.resetZoom();
    });

    // Details panel
    $('#btn-close-panel').on('click', function() {
        closeDetailsPanel();
        if (mindmap) mindmap.deselectNode();
    });

    $('#btn-apply-changes').on('click', applyNodeChanges);

    // Apply changes on Enter in label field
    $('#node-label').on('keypress', function(e) {
        if (e.which === 13) {
            applyNodeChanges();
        }
    });

    // Context menu actions
    $('#ctx-add-child').on('click', function() {
        hideContextMenu();
        addChildNode();
    });

    $('#ctx-edit').on('click', function() {
        hideContextMenu();
        const selected = mindmap.getSelectedNode();
        if (selected) {
            openDetailsPanel(selected);
            $('#node-label').focus().select();
        }
    });

    $('#ctx-delete').on('click', function() {
        hideContextMenu();
        deleteSelectedNode();
    });

    // Hide context menu on click elsewhere
    $(document).on('click', function(e) {
        if (!$(e.target).closest('#context-menu').length) {
            hideContextMenu();
        }
    });

    // Keyboard shortcuts
    $(document).on('keydown', function(e) {
        // Only handle shortcuts when in editor
        if (!$('#editor-page').hasClass('active')) return;

        // Ignore if typing in input/textarea
        if ($(e.target).is('input, textarea')) return;

        // Ctrl+S to save
        if (e.ctrlKey && e.key === 's') {
            e.preventDefault();
            saveProject();
        }

        // Delete key to delete node
        if (e.key === 'Delete') {
            deleteSelectedNode();
        }

        // Escape to deselect/close panel
        if (e.key === 'Escape') {
            if ($('#details-panel').hasClass('open')) {
                closeDetailsPanel();
                if (mindmap) mindmap.deselectNode();
            }
            hideContextMenu();
        }

        // + to zoom in
        if (e.key === '+' || e.key === '=') {
            if (mindmap) mindmap.zoomIn();
        }

        // - to zoom out
        if (e.key === '-') {
            if (mindmap) mindmap.zoomOut();
        }
    });

    // Escape key to close modals
    $(document).on('keydown', function(e) {
        if (e.key === 'Escape') {
            hideAllModals();
            hideContextMenu();
        }
    });

    // Warn before leaving with unsaved changes
    $(window).on('beforeunload', function() {
        if (isDirty) {
            return 'You have unsaved changes. Are you sure you want to leave?';
        }
    });

    // Handle window resize
    $(window).on('resize', function() {
        if (mindmap && currentProject) {
            // Re-center view on resize
            setTimeout(() => mindmap.centerView(), 100);
        }
    });
});
