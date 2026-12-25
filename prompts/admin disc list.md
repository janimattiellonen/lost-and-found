# Admin disc list

Create a new branch.

The frontpage table does not list discs marked as returned, donated or sold.

Sometimes I might need to be able to search for previously "closed" cases.

I'd like to have a new page that allows me to search for a disc using phone number and disc
but ignoring the status of the discs. Additionally the page doesn't have to show anything by
default: I must manually make a search.

Route: /admin/discs
Menu item label: "Kaikki kiekot" (add after "Noputolista" menu item). Only visible if signed in.
Feature only available if signed in.

Create a spec using skill "agent-skills:spec". Store the spec in "/specs".
