<?php
/**
 * Основные параметры WordPress.
 *
 * Скрипт для создания wp-config.php использует этот файл в процессе установки.
 * Необязательно использовать веб-интерфейс, можно скопировать файл в "wp-config.php"
 * и заполнить значения вручную.
 *
 * Этот файл содержит следующие параметры:
 *
 * * Настройки базы данных
 * * Секретные ключи
 * * Префикс таблиц базы данных
 * * ABSPATH
 *
 * @link https://ru.wordpress.org/support/article/editing-wp-config-php/
 *
 * @package WordPress
 */

// ** Параметры базы данных: Эту информацию можно получить у вашего хостинг-провайдера ** //
/** Имя базы данных для WordPress */
define( 'DB_NAME', 'dev-local.gi.by' );

/** Имя пользователя базы данных */
define( 'DB_USER', 'root' );

/** Пароль к базе данных */
define( 'DB_PASSWORD', '' );

/** Имя сервера базы данных */
define( 'DB_HOST', 'mysql-8.0' );

/** Кодировка базы данных для создания таблиц. */
define( 'DB_CHARSET', 'utf8mb4' );

/** Схема сопоставления. Не меняйте, если не уверены. */
define( 'DB_COLLATE', '' );

/**#@+
 * Уникальные ключи и соли для аутентификации.
 *
 * Смените значение каждой константы на уникальную фразу. Можно сгенерировать их с помощью
 * {@link https://api.wordpress.org/secret-key/1.1/salt/ сервиса ключей на WordPress.org}.
 *
 * Можно изменить их, чтобы сделать существующие файлы cookies недействительными.
 * Пользователям потребуется авторизоваться снова.
 *
 * @since 2.6.0
 */
define( 'AUTH_KEY',         '~7$)))j&iM~$w<|Q0!p]Is4xZ8V%79fO;6<~9cE0KHRqj3g9U{$@<AbHVJJqQ;bx' );
define( 'SECURE_AUTH_KEY',  '|/^Xzrq^%goSF_Ix;#` WS?K{jx-g@Di.u4mE_7:2F/7rIi5xkAAM_Kyd6$q~6F!' );
define( 'LOGGED_IN_KEY',    '@v J3li<Boca?fUgP;)MYKH1yAhY98dt]]9H]C<ASi)@O/VpJyes{[R*p#U/<v*h' );
define( 'NONCE_KEY',        '#[?mU!@N]uz4&<&/$SPlbGfrC#=nuRU/5Zc@buSj2Md[;^DuCfoYYL4:[ h_fC4T' );
define( 'AUTH_SALT',        'Hm(C SPk _*x+yFr=ngt>`~6!sJgO8`5NnfFQX~.>m]$Zln+D]&nBH2&[3Y(~nfI' );
define( 'SECURE_AUTH_SALT', '|N!xJ(s|2B#eKGuurAZYS<zVl(s<Be6NAnxIjxjF|GH/-Fi*AxS&n# f/MweRk[o' );
define( 'LOGGED_IN_SALT',   'upE>Mo `^L~;nO|*U)kHSO,E@/G398)zU`$RGXn*&z@U8w?sEA{z>!IllL=Ap?$l' );
define( 'NONCE_SALT',       '..(a2+lw34yjpf#WQF}@Ort^jX!ub|m_]aVNX@jvc:zV~vl:!e.]tR+|:0+b$+AV' );

/**#@-*/

/**
 * Префикс таблиц в базе данных WordPress.
 *
 * Можно установить несколько сайтов в одну базу данных, если использовать
 * разные префиксы. Пожалуйста, указывайте только цифры, буквы и знак подчеркивания.
 *
 * В процессе установки указанный префикс добавляется к именам таблиц базы данных.
 * Если изменить это значение после установки WordPress, то сайт снова перейдёт
 * в режим установки.
 *
 * @link https://developer.wordpress.org/advanced-administration/wordpress/wp-config/#table-prefix
 */
$table_prefix = 'wp_';

/**
 * Для разработчиков: Режим отладки WordPress.
 *
 * Измените это значение на true, чтобы включить отображение уведомлений при разработке.
 * Разработчикам плагинов и тем настоятельно рекомендуется использовать WP_DEBUG
 * в своём рабочем окружении.
 *
 * Информацию о других отладочных константах можно найти в документации.
 *
 * @link https://ru.wordpress.org/support/article/debugging-in-wordpress/
 */
define( 'WP_DEBUG', false );

/* Произвольные значения добавляйте между этой строкой и надписью "дальше не редактируем". */



/* Это всё, дальше не редактируем. Успехов! */

/** Абсолютный путь к директории WordPress. */
if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', __DIR__ . '/' );
}

/** Инициализирует переменные WordPress и подключает файлы. */
require_once ABSPATH . 'wp-settings.php';
