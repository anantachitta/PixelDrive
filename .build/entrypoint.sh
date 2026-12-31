#!/bin/sh
supervisord -c ./aria2.supervisor.conf
exec ./pixeldrive
