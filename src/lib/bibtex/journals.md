# Journal abbreviations

The bundled JSON uses the [JabRef journal lists](https://github.com/JabRef/abbrv.jabref.org/tree/49328907c09ce2620dded6ef21f5cf5ab0c4d73b/journals)
from revision 4932890, released under [CC0 1.0](https://github.com/JabRef/abbrv.jabref.org/blob/49328907c09ce2620dded6ef21f5cf5ab0c4d73b/LICENSE.md).

This is a filtered snapshot with selected corrections and additional common titles.
Sources in priority order are IEEE, ACS, UBC, lifescience, general and mechanical.
The selection favors dotted abbreviations in science, engineering, computing and
medicine. It excludes unchanged names, conference listings, TeX markup and keys
that would abbreviate an existing output again.

To add a journal, use its normalized full title as the key and the display
abbreviation as the value. Keep the file sorted. The journal tests check
all keys and verify that a second pass leaves every abbreviation unchanged.
The app loads this asset from its own build on demand. No reference data is sent.
