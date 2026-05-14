page_viewed	Page View	Any page loads	page_name: login | dashboard | conversations | agents | knowledge_base | custom_rules | users | settings | upload_recordings	Client	Completed
view_clicked	Click	Click on any view action	page: conversations | agents | knowledge_base	Client	Completed
filter_clicked	Click	Click on filter button	filter: red_flag | green_flag | manual_upload | google_meet | phone_call	Client	Completed
search_performed	Input	Type in search box	query, page: conversations	Client	Completed
row_clicked	Click	Click table row	page: conversations | users | agents	Client	Removed
tab_switched	Click	Switch tabs	tab: users | roles_permissions	Client	Completed
quick_action_clicked	Click	Click quick action	action: add_bot_meeting | upload_recordings	Client	Completed
action_clicked	Click	Click action button	action: edit | delete | view_calls | move_to_sop	Client	Pending
toggle_changed	Toggle	Toggle switch	toggle: email_alerts | pii_masking | rule_active	Client	Completed
dropdown_changed	Input	Change dropdown value	dropdown: timezone | industry | data_retention | role | time_filter	Client	Completed
input_changed	Input	Edit any input field	field: display_name | company_name	Client	Completed
button_clicked	Click	Click button	button: save | save_changes | invite_user | create_rule | add_knowledge | connect_slack | view_logs | request_deletion	Client	Completed
upload_clicked	Click	Click upload area	upload_type: files | paste_link	Client	Completed
file_dropped	Action	Drag and drop files	file_type: audio | video	Client	Completed
profile_menu_clicked	Click	Click profile menu item	menu_item: my_account | settings | logout	Client	Completed
integration_clicked	Click	Click integration	integration: google_drive | notion	Client	Completed
magic_link_sent	Server	Magic link sent to email	email	Server	Completed
user_authenticated	Server	User successfully authenticated	user_id, email, method: magic_link	Server	Completed
conversation_created	Server	New conversation created	conversation_id, agent, channel, source	Server	Completed
conversation_processed	Server	Conversation processing completed	conversation_id, status, flag, duration	Server	Pending
user_invited	Server	New user invited	invited_email, role, inviter_id	Server	Completed
user_role_changed	Server	User role updated	user_id, old_role, new_role	Server	Completed
rule_created	Server	Custom rule created	rule_id, rule_name, key	Server	Completed
rule_toggled	Server	Rule activated/paused	rule_id, rule_name, status	Server	Completed
knowledge_added	Server	Knowledge source added	knowledge_id, source_type, name	Server	Completed
knowledge_deleted	Server	Knowledge source deleted	knowledge_id, name	Server	Completed
settings_updated	Server	Settings saved	settings_keys: email_alerts | pii_masking | timezone | industry | data_retention	Server	Completed

## Frontend Build Env

`VITE_*` variables are client-bundled values in this app. They must exist when `vite build` runs; setting them only in the runtime container env will not make them available to `import.meta.env` in the browser.

To add a new `VITE_` variable:

1. Add the key to [src/lib/schema/env.ts](/home/kryo/Desktop/Vera/vera-ai-frontend/src/lib/schema/env.ts:1) if the server also reads it from `process.env`.
2. Add an optional Docker `ARG`/`ENV` pair in [Dockerfile](/home/kryo/Desktop/Vera/vera-ai-frontend/Dockerfile:10).
3. Forward the value from [scripts/push-frontend.sh](/home/kryo/Desktop/Vera/scripts/push-frontend.sh:1) as a `--build-arg`.
4. Rebuild the frontend Docker image so `npx vite build` picks it up.

Current build path:

- [Dockerfile](/home/kryo/Desktop/Vera/vera-ai-frontend/Dockerfile:12) accepts optional build args before running `vite build`.
- [scripts/push-frontend.sh](/home/kryo/Desktop/Vera/scripts/push-frontend.sh:1) forwards `VITE_MIXPANEL_SECRET` when it is set in the shell.
- Client code should read these values with `import.meta.env.VITE_<NAME>`.

Only pass values that are safe to ship to the browser bundle. Do not pass backend-only secrets as build args.
