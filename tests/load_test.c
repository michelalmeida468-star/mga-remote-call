#include <obs.h>
#include <assert.h>
#include <stdio.h>
int main(void)
{
	assert(obs_startup("en-US", NULL, NULL));
	obs_module_t *m = NULL;
	assert(obs_open_module(&m, "./mga-remote-call.so", "./data") == MODULE_SUCCESS);
	assert(obs_init_module(m));
	obs_data_t *cfg = obs_data_create();
	obs_data_set_int(cfg, "canvas_width", 1280);
	obs_source_t *a = obs_source_create("mga_remote_call", "a", cfg, NULL);
	obs_source_t *b = obs_source_create("mga_remote_call", "b", NULL, NULL);
	assert(a && b);
	assert(obs_source_get_width(a) == 1280 && obs_source_get_height(a) == 720);
	assert(obs_source_get_width(b) == 1920);
	obs_source_t *c = obs_load_source(obs_save_source(a));
	assert(c && obs_source_get_width(c) == 1280);
	puts("PASS: register, two instances, sizes, save/restore");
	return 0;
}
