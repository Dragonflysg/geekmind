/**
 * MindMap Renderer using D3.js
 * Handles node rendering, connections, zoom, and pan
 */

class MindMapRenderer {
    constructor(containerId, options = {}) {
        this.containerId = containerId;
        this.options = {
            nodeWidth: 180,
            nodeHeight: 50,
            nodeRadius: 12,
            horizontalSpacing: 250,
            verticalSpacing: 80,
            ...options
        };

        // Color palette for different depth levels
        this.depthColors = [
            '#4a90d9',  // Depth 0 - Blue
            '#7c4dff',  // Depth 1 - Purple
            '#00bcd4',  // Depth 2 - Cyan
            '#4caf50',  // Depth 3 - Green
            '#ff9800',  // Depth 4 - Orange
            '#e91e63',  // Depth 5 - Pink
            '#9c27b0',  // Depth 6 - Deep Purple
            '#009688',  // Depth 7 - Teal
        ];

        this.svg = null;
        this.g = null;
        this.zoom = null;
        this.data = null;
        this.selectedNode = null;
        this.currentZoom = 1;

        this.onNodeClick = null;
        this.onNodeRightClick = null;
        this.onNodeDoubleClick = null;

        this.init();
    }

    init() {
        const container = d3.select(`#${this.containerId}`);
        this.svg = container.select('svg');

        // Clear any existing content
        this.svg.selectAll('*').remove();

        // Create main group for zoom/pan
        this.g = this.svg.append('g').attr('class', 'mindmap-group');

        // Create groups for links and nodes (links behind nodes)
        this.linksGroup = this.g.append('g').attr('class', 'links-group');
        this.nodesGroup = this.g.append('g').attr('class', 'nodes-group');

        // Setup zoom behavior
        this.zoom = d3.zoom()
            .scaleExtent([0.1, 3])
            .on('zoom', (event) => {
                this.g.attr('transform', event.transform);
                this.currentZoom = event.transform.k;
                if (this.onZoomChange) {
                    this.onZoomChange(Math.round(this.currentZoom * 100));
                }
            });

        this.svg.call(this.zoom);

        // Click on background to deselect
        this.svg.on('click', (event) => {
            if (event.target === this.svg.node()) {
                this.deselectNode();
            }
        });
    }

    getDepthColor(depth) {
        return this.depthColors[depth % this.depthColors.length];
    }

    setData(data) {
        this.data = data;
        this.render();
        this.centerView();
    }

    render() {
        if (!this.data) return;

        // Convert hierarchical data to D3 hierarchy
        const root = d3.hierarchy(this.data);

        // Create tree layout
        const treeLayout = d3.tree()
            .nodeSize([this.options.verticalSpacing, this.options.horizontalSpacing])
            .separation((a, b) => {
                return a.parent === b.parent ? 1.2 : 1.5;
            });

        // Apply layout
        treeLayout(root);

        // Get all nodes and links
        const nodes = root.descendants();
        const links = root.links();

        // Render links (curved lines)
        this.renderLinks(links);

        // Render nodes
        this.renderNodes(nodes);
    }

    renderLinks(links) {
        // Custom link generator for curved lines
        const linkGenerator = d3.linkHorizontal()
            .x(d => d.y)
            .y(d => d.x);

        const linkSelection = this.linksGroup.selectAll('.link')
            .data(links, d => d.target.data.id);

        // Exit
        linkSelection.exit().remove();

        // Enter + Update
        const linkEnter = linkSelection.enter()
            .append('path')
            .attr('class', 'link');

        linkEnter.merge(linkSelection)
            .attr('d', linkGenerator)
            .attr('stroke', d => this.getDepthColor(d.source.depth))
            .attr('stroke-opacity', 0.6);
    }

    renderNodes(nodes) {
        const self = this;

        const nodeSelection = this.nodesGroup.selectAll('.node-group')
            .data(nodes, d => d.data.id);

        // Exit
        nodeSelection.exit().remove();

        // Enter
        const nodeEnter = nodeSelection.enter()
            .append('g')
            .attr('class', 'node-group')
            .attr('transform', d => `translate(${d.y}, ${d.x})`);

        // Add rectangle
        nodeEnter.append('rect')
            .attr('class', 'node-rect')
            .attr('x', -this.options.nodeWidth / 2)
            .attr('y', -this.options.nodeHeight / 2)
            .attr('width', this.options.nodeWidth)
            .attr('height', this.options.nodeHeight)
            .attr('rx', this.options.nodeRadius)
            .attr('ry', this.options.nodeRadius);

        // Add text
        nodeEnter.append('text')
            .attr('class', 'node-text')
            .attr('dy', '0.35em');

        // Add indicator for nodes with details
        nodeEnter.append('circle')
            .attr('class', 'details-indicator')
            .attr('cx', this.options.nodeWidth / 2 - 15)
            .attr('cy', -this.options.nodeHeight / 2 + 15)
            .attr('r', 6)
            .attr('fill', '#00d4ff')
            .attr('opacity', 0);

        // Merge enter + update
        const nodeUpdate = nodeEnter.merge(nodeSelection);

        nodeUpdate.attr('transform', d => `translate(${d.y}, ${d.x})`);

        // Update rectangle colors based on depth
        nodeUpdate.select('.node-rect')
            .attr('fill', d => this.getDepthColor(d.depth))
            .attr('stroke', d => d3.color(this.getDepthColor(d.depth)).darker(0.5))
            .attr('stroke-width', 2);

        // Update text (truncate if too long)
        nodeUpdate.select('.node-text')
            .text(d => this.truncateText(d.data.label, 20));

        // Update details indicator
        nodeUpdate.select('.details-indicator')
            .attr('opacity', d => d.data.details && d.data.details.trim() ? 1 : 0);

        // Update selected state
        nodeUpdate.classed('selected', d => this.selectedNode && d.data.id === this.selectedNode.data.id);

        // Event handlers
        nodeUpdate
            .on('click', function(event, d) {
                event.stopPropagation();
                self.selectNode(d);
                if (self.onNodeClick) {
                    self.onNodeClick(d);
                }
            })
            .on('dblclick', function(event, d) {
                event.stopPropagation();
                if (self.onNodeDoubleClick) {
                    self.onNodeDoubleClick(d);
                }
            })
            .on('contextmenu', function(event, d) {
                event.preventDefault();
                event.stopPropagation();
                self.selectNode(d);
                if (self.onNodeRightClick) {
                    self.onNodeRightClick(event, d);
                }
            });
    }

    truncateText(text, maxLength) {
        if (!text) return '';
        if (text.length <= maxLength) return text;
        return text.substring(0, maxLength - 3) + '...';
    }

    selectNode(node) {
        this.selectedNode = node;
        this.nodesGroup.selectAll('.node-group')
            .classed('selected', d => d.data.id === node.data.id);
    }

    deselectNode() {
        this.selectedNode = null;
        this.nodesGroup.selectAll('.node-group').classed('selected', false);
        if (this.onNodeDeselect) {
            this.onNodeDeselect();
        }
    }

    getSelectedNode() {
        return this.selectedNode;
    }

    centerView() {
        if (!this.data) return;

        const svgNode = this.svg.node();
        const bounds = svgNode.getBoundingClientRect();
        const width = bounds.width;
        const height = bounds.height;

        // Reset zoom and center
        this.svg.transition()
            .duration(500)
            .call(
                this.zoom.transform,
                d3.zoomIdentity
                    .translate(width / 4, height / 2)
                    .scale(0.8)
            );
    }

    zoomIn() {
        this.svg.transition()
            .duration(300)
            .call(this.zoom.scaleBy, 1.3);
    }

    zoomOut() {
        this.svg.transition()
            .duration(300)
            .call(this.zoom.scaleBy, 0.7);
    }

    resetZoom() {
        this.centerView();
    }

    setZoomLevel(level) {
        const currentTransform = d3.zoomTransform(this.svg.node());
        this.svg.transition()
            .duration(300)
            .call(
                this.zoom.transform,
                d3.zoomIdentity
                    .translate(currentTransform.x, currentTransform.y)
                    .scale(level / 100)
            );
    }

    // Helper to generate unique IDs
    static generateId() {
        return 'node_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }

    // Find a node by ID in the data tree
    findNodeById(node, id) {
        if (node.id === id) return node;
        if (node.children) {
            for (const child of node.children) {
                const found = this.findNodeById(child, id);
                if (found) return found;
            }
        }
        return null;
    }

    // Find parent of a node by ID
    findParentById(node, id, parent = null) {
        if (node.id === id) return parent;
        if (node.children) {
            for (const child of node.children) {
                const found = this.findParentById(child, id, node);
                if (found) return found;
            }
        }
        return null;
    }

    // Add a child node to the selected node
    addChildToSelected(label = 'New Node') {
        if (!this.selectedNode) return null;

        const parentData = this.findNodeById(this.data, this.selectedNode.data.id);
        if (!parentData) return null;

        if (!parentData.children) {
            parentData.children = [];
        }

        const newNode = {
            id: MindMapRenderer.generateId(),
            label: label,
            details: '',
            children: []
        };

        parentData.children.push(newNode);
        this.render();

        return newNode;
    }

    // Delete the selected node (except root)
    deleteSelected() {
        if (!this.selectedNode || this.selectedNode.depth === 0) {
            return false; // Can't delete root
        }

        const parent = this.findParentById(this.data, this.selectedNode.data.id);
        if (!parent) return false;

        const index = parent.children.findIndex(c => c.id === this.selectedNode.data.id);
        if (index > -1) {
            parent.children.splice(index, 1);
            this.deselectNode();
            this.render();
            return true;
        }

        return false;
    }

    // Update a node's data
    updateNodeData(nodeId, updates) {
        const node = this.findNodeById(this.data, nodeId);
        if (node) {
            Object.assign(node, updates);
            this.render();
            return true;
        }
        return false;
    }

    // Get the raw data
    getData() {
        return this.data;
    }
}

// Export for use in app.js
window.MindMapRenderer = MindMapRenderer;
