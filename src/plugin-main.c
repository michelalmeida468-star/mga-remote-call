/* MGA Remote Call - SPDX-License-Identifier: GPL-2.0-or-later */
#include <obs-module.h>
OBS_DECLARE_MODULE()
OBS_MODULE_USE_DEFAULT_LOCALE("mga-remote-call", "en-US")

struct mga_source { uint32_t width, height; };

static const char *mga_name(void *u) { UNUSED_PARAMETER(u); return "MGA Remote Call"; }

static void mga_update(void *data, obs_data_t *settings)
{
	struct mga_source *s = data;
	uint32_t w = (uint32_t)obs_data_get_int(settings, "canvas_width");
	uint32_t h = w * 9 / 16;
	if (!w) { /* auto: OBS base canvas */
		struct obs_video_info ovi;
		bool ok = obs_get_video_info(&ovi);
		w = ok ? ovi.base_width : 1920;
		h = ok ? ovi.base_height : 1080;
	}
	s->width = w;
	s->height = h;
}

static void *mga_create(obs_data_t *settings, obs_source_t *source)
{
	UNUSED_PARAMETER(source);
	struct mga_source *s = bzalloc(sizeof(*s));
	mga_update(s, settings);
	return s;
}

static void mga_destroy(void *d) { bfree(d); }
static uint32_t mga_width(void *d) { return ((struct mga_source *)d)->width; }
static uint32_t mga_height(void *d) { return ((struct mga_source *)d)->height; }
static void mga_defaults(obs_data_t *d) { obs_data_set_default_int(d, "canvas_width", 0); }

static obs_properties_t *mga_properties(void *u)
{
	UNUSED_PARAMETER(u);
	obs_properties_t *p = obs_properties_create();
	obs_property_t *l = obs_properties_add_list(p, "canvas_width", obs_module_text("Canvas"),
		OBS_COMBO_TYPE_LIST, OBS_COMBO_FORMAT_INT);
	obs_property_list_add_int(l, obs_module_text("Auto"), 0);
	obs_property_list_add_int(l, "640x360", 640);
	obs_property_list_add_int(l, "1280x720", 1280);
	obs_property_list_add_int(l, "1920x1080", 1920);
	obs_properties_add_text(p, "status", obs_module_text("Status"), OBS_TEXT_INFO);
	return p;
}

static struct obs_source_info mga_info = {
	.id = "mga_remote_call",
	.type = OBS_SOURCE_TYPE_INPUT,
	.output_flags = OBS_SOURCE_VIDEO,
	.get_name = mga_name,
	.create = mga_create,
	.destroy = mga_destroy,
	.update = mga_update,
	.get_width = mga_width,
	.get_height = mga_height,
	.get_defaults = mga_defaults,
	.get_properties = mga_properties,
};

bool obs_module_load(void) { obs_register_source(&mga_info); return true; }
