/**
 * "Set as Performer Image": use an image already in Stash as a performer's image.
 *
 * Adds an operation to every image list (next to Stash's own Set Cover) and a
 * button to the image page. Both open one dialog that compares the current and
 * new image, because setting a performer image overwrites the old one.
 *
 * Needs Stash 0.31 or newer for the list operation (FilteredImageList).
 */
(function () {
  "use strict";

  const { graphqlRequest, getBasePath, performerIdFromPath } = window.PerformerImageSearch;
  const OPERATION_TEXT = "Set as Performer Image…";

  // ---- Data ----

  const TARGET_QUERY = `
    query PerformerImageTarget($imageId: ID!, $performerId: ID!, $onPage: Boolean!) {
      findImage(id: $imageId) {
        id
        visual_files {
          ... on ImageFile { width height size }
          ... on VideoFile { width height size }
        }
        performers { ...TargetPerformer }
      }
      findPerformer(id: $performerId) @include(if: $onPage) { ...TargetPerformer }
    }
    fragment TargetPerformer on Performer {
      id name disambiguation alias_list birthdate death_date image_path
    }
  `;

  /** Same-origin URL of an image file, whatever host Stash puts in paths.image. */
  function imageUrl(imageId, kind = "image") {
    return `${getBasePath()}image/${encodeURIComponent(imageId)}/${kind}`;
  }

  /**
   * What the dialog needs: the image's file, its performers, and which performer
   * to preselect: the page's own, else the only one tagged, else none.
   */
  async function loadTarget(imageId, performerId) {
    const data = await graphqlRequest(TARGET_QUERY, {
      imageId,
      performerId: performerId || "0",
      onPage: !!performerId,
    });
    const image = data && data.findImage;
    if (!image) throw new Error("Image not found");
    // Not judged by type: Stash stores GIFs as VideoFile, like real clips. The
    // dialog's preview decides whether the file is usable.
    const file = (image.visual_files || [])[0];
    const performers = image.performers || [];
    const selected = data.findPerformer || (performers.length === 1 ? performers[0] : null);
    return { file, performers, selected };
  }

  /**
   * Read an image file as a data URL. The browser reads it because it has the
   * login session; given a URL, the Stash server would have to fetch from itself.
   */
  async function readImage(imageId) {
    const response = await fetch(imageUrl(imageId));
    if (!response.ok) throw new Error(`Could not read the image file (HTTP ${response.status})`);
    const blob = await response.blob();
    // A login page or a clip; formats the server can't name come as octet-stream
    if (/^(text|video)\//.test(blob.type)) throw new Error(`Not an image file (${blob.type})`);
    if (!blob.size) throw new Error("The image file is empty");
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function describeFile(file) {
    if (!file) return "";
    const mb = file.size / (1024 * 1024);
    const size = mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.ceil(file.size / 1024)} KB`;
    return `${file.width} × ${file.height}, ${size}`;
  }

  // ---- Opening the dialog from a list ----

  // An operation's onClick runs outside React, so each list mounts a host that
  // shows the dialog inside Stash's own providers. The newest one is used.
  const hosts = [];

  function addHost(open) {
    hosts.push(open);
    return () => {
      const i = hosts.indexOf(open);
      if (i >= 0) hosts.splice(i, 1);
    };
  }

  const operation = {
    text: OPERATION_TEXT,
    isDisplayed: (_result, _filter, selectedIds) => selectedIds.size === 1,
    onClick: async (_result, _filter, selectedIds) => {
      const [imageId] = selectedIds;
      const open = hosts[hosts.length - 1];
      if (!imageId || !open) return;
      open({ imageId, performerId: performerIdFromPath(window.location.pathname) });
    },
  };

  // ---- React ----

  function register() {
    const { React, patch } = PluginApi;
    const h = React.createElement;

    function Picture({ label, src, note, onLoad, onError }) {
      return h("figure", { className: "pis-compare-item" },
        h("figcaption", null, label),
        src ? h("img", { key: src, src, alt: label, onLoad, onError }) : h("div", { className: "pis-compare-empty" }, "Choose a performer"),
        h("small", { className: "text-muted" }, note || "\u00a0"));
    }

    function SetImageDialog({ imageId, performerId, onClose }) {
      const { Modal, Button } = PluginApi.libraries.Bootstrap;
      const loadingComponents = PluginApi.hooks.useLoadComponents([
        PluginApi.loadableComponents.PerformerSelect,
      ]);
      const Toast = PluginApi.hooks.useToast();
      // Stash's own hook: it refreshes every cached list and card with the performer
      const [updatePerformer] = PluginApi.utils.StashService.usePerformerUpdate();
      const [target, setTarget] = React.useState(null);
      const [performer, setPerformer] = React.useState(null);
      const [error, setError] = React.useState(null);
      const [saving, setSaving] = React.useState(false);
      // Only an image the browser can show may replace the old one, which is lost
      const [previewLoaded, setPreviewLoaded] = React.useState(false);

      // Stash's page hotkeys (favorite, edit, delete) stay off behind the dialog
      React.useEffect(() => {
        const { Mousetrap } = PluginApi.libraries;
        Mousetrap.pause();
        return () => Mousetrap.unpause();
      }, []);

      React.useEffect(() => {
        let current = true;
        loadTarget(imageId, performerId).then(
          (t) => {
            if (!current) return;
            setTarget(t);
            setPerformer(t.selected);
          },
          (e) => { if (current) setError(e.message); }
        );
        return () => { current = false; };
      }, [imageId, performerId]);

      async function save() {
        setSaving(true);
        setError(null);
        try {
          const image = await readImage(imageId);
          await updatePerformer({ variables: { input: { id: performer.id, image } } });
        } catch (e) {
          setError(`Failed to set the image: ${e.message}`);
          setSaving(false);
          return;
        }
        Toast.success(`Set the image of ${performer.name}`);
        onClose();
      }

      function renderBody() {
        if (!target || loadingComponents) return error ? null : h("p", null, "Loading…");
        const { PerformerSelect } = PluginApi.components;
        return h(React.Fragment, null,
          // Suggestions only: tags may be missing or wrong, so the select below takes anyone
          target.performers.length > 0 && h("div", { className: "pis-tagged" },
            h("span", { className: "text-muted" }, "Tagged on this image:"),
            target.performers.map((p) => h(Button, {
              key: p.id,
              size: "sm",
              variant: performer && performer.id === p.id ? "primary" : "secondary",
              disabled: saving,
              onClick: () => setPerformer(p),
            }, p.disambiguation ? `${p.name} (${p.disambiguation})` : p.name))),
          h(PerformerSelect, {
            values: performer ? [performer] : [],
            onSelect: (items) => setPerformer(items[0] || null),
            creatable: false,
            isDisabled: saving,
          }),
          h("div", { className: "pis-compare" },
            h(Picture, { label: "Current", src: performer && performer.image_path }),
            h(Picture, {
              label: "New",
              src: imageUrl(imageId),
              note: describeFile(target.file),
              onLoad: () => setPreviewLoaded(true),
              onError: () => setError("Your browser can't show this file as an image. Video clips and some formats can't be used."),
            })),
          h("p", { className: "text-muted mb-0" }, "This replaces the current image. Stash does not keep the old one."));
      }

      const close = () => { if (!saving) onClose(); };
      return h(Modal, { show: true, onHide: close, className: "pis-set-image" },
        h(Modal.Header, null, h("span", null, "Set Performer Image")),
        h(Modal.Body, null,
          renderBody(),
          error && h("div", { className: "alert alert-danger mt-3 mb-0", role: "alert" }, error)),
        h(Modal.Footer, null,
          h(Button, { variant: "secondary", disabled: saving, onClick: close }, "Cancel"),
          h(Button, { variant: "primary", disabled: saving || !previewLoaded || !performer, onClick: save },
            saving ? "Saving…" : "Set Image")));
    }

    function DialogHost() {
      const [open, setOpen] = React.useState(null);
      React.useEffect(() => addHost(setOpen), []);
      return open && h(SetImageDialog, { ...open, onClose: () => setOpen(null) });
    }

    function ImagePageButton({ imageId }) {
      const { Button } = PluginApi.libraries.Bootstrap;
      const [open, setOpen] = React.useState(false);
      return h("div", { className: "pis-image-page-action" },
        h(Button, { variant: "secondary", size: "sm", onClick: () => setOpen(true) }, OPERATION_TEXT),
        open && h(SetImageDialog, { imageId, performerId: null, onClose: () => setOpen(false) }));
    }

    patch.before("FilteredImageList", (props, ...rest) => [
      { ...props, extraOperations: [...(props.extraOperations || []), operation] },
      ...rest,
    ]);
    // "after" patches get the component's arguments, then what it rendered
    patch.after("FilteredImageList", (...args) =>
      h(React.Fragment, null, args[args.length - 1], h(DialogHost)));
    patch.after("ImageDetailPanel", (...args) =>
      h(React.Fragment, null, args[args.length - 1], h(ImagePageButton, { imageId: args[0].image.id })));
  }

  if (PluginApi.patch && PluginApi.React) register();

  // Test hook: only active when a test sets window.__PERFORMER_IMAGE_SEARCH_TEST__
  if (window.__PERFORMER_IMAGE_SEARCH_TEST__) {
    window.__PERFORMER_IMAGE_SEARCH_TEST__.library = {
      operation, addHost, loadTarget, readImage, describeFile,
    };
  }
})();
