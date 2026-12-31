package controllers

import (
	"strconv"

	"github.com/cloudreve/Cloudreve/v4/pkg/adminstore"
	"github.com/cloudreve/Cloudreve/v4/pkg/serializer"
	"github.com/gin-gonic/gin"
)

// AdminListEvents returns recent PixelDrive audit/system events.
func AdminListEvents(c *gin.Context) {
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "200"))
	c.JSON(200, serializer.Response{
		Code: 0,
		Data: adminstore.Default().ListEvents(limit),
	})
}

// AdminCreateEvent records a new event entry.
func AdminCreateEvent(c *gin.Context) {
	var body adminstore.EventRecord
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(400, ErrorResponse(serializer.NewError(serializer.CodeParamErr, "Invalid event payload", err)))
		return
	}
	rec := adminstore.Default().AddEvent(body)
	c.JSON(200, serializer.Response{Code: 0, Data: rec})
}

// AdminClearEvents clears the event ring buffer.
func AdminClearEvents(c *gin.Context) {
	adminstore.Default().ClearEvents()
	c.JSON(200, serializer.Response{Code: 0})
}

// AdminListAbuse returns all abuse reports.
func AdminListAbuse(c *gin.Context) {
	c.JSON(200, serializer.Response{
		Code: 0,
		Data: adminstore.Default().ListAbuse(),
	})
}

// CreateAbuseReport handles both public and admin abuse report submissions.
func CreateAbuseReport(c *gin.Context) {
	var body adminstore.AbuseReport
	if err := c.ShouldBindJSON(&body); err != nil || body.TargetURI == "" || body.Reason == "" {
		c.JSON(400, ErrorResponse(serializer.NewError(serializer.CodeParamErr, "target_uri and reason are required", err)))
		return
	}
	rec := adminstore.Default().AddAbuse(body)
	adminstore.Default().AddEvent(adminstore.EventRecord{
		Category: "admin",
		Severity: "warn",
		Actor:    body.Reporter,
		Message:  "Abuse report submitted for " + body.TargetURI,
	})
	c.JSON(200, serializer.Response{Code: 0, Data: rec})
}

// AdminUpdateAbuse updates an abuse report status/resolution.
func AdminUpdateAbuse(c *gin.Context) {
	id := c.Param("id")
	var body struct {
		Status     string `json:"status"`
		Resolution string `json:"resolution"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(400, ErrorResponse(serializer.NewError(serializer.CodeParamErr, "Invalid payload", err)))
		return
	}
	rec, ok := adminstore.Default().UpdateAbuse(id, body.Status, body.Resolution)
	if !ok {
		c.JSON(404, ErrorResponse(serializer.NewError(serializer.CodeNotFound, "Report not found", nil)))
		return
	}
	c.JSON(200, serializer.Response{Code: 0, Data: rec})
}

// AdminDeleteAbuse deletes an abuse report.
func AdminDeleteAbuse(c *gin.Context) {
	if !adminstore.Default().DeleteAbuse(c.Param("id")) {
		c.JSON(404, ErrorResponse(serializer.NewError(serializer.CodeNotFound, "Report not found", nil)))
		return
	}
	c.JSON(200, serializer.Response{Code: 0})
}

// AdminListOrders returns all storage plan orders.
func AdminListOrders(c *gin.Context) {
	c.JSON(200, serializer.Response{
		Code: 0,
		Data: adminstore.Default().ListOrders(),
	})
}

// AdminCreateOrder creates a new storage plan order / manual grant.
func AdminCreateOrder(c *gin.Context) {
	var body adminstore.OrderRecord
	if err := c.ShouldBindJSON(&body); err != nil || body.UserEmail == "" || body.PlanName == "" {
		c.JSON(400, ErrorResponse(serializer.NewError(serializer.CodeParamErr, "user_email and plan_name are required", err)))
		return
	}
	rec := adminstore.Default().AddOrder(body)
	adminstore.Default().AddEvent(adminstore.EventRecord{
		Category: "admin",
		Severity: "info",
		Actor:    "admin",
		Message:  "Storage plan order created for " + body.UserEmail + " (" + body.PlanName + ")",
	})
	c.JSON(200, serializer.Response{Code: 0, Data: rec})
}

// AdminUpdateOrder updates an order status/note.
func AdminUpdateOrder(c *gin.Context) {
	id := c.Param("id")
	var body struct {
		Status string `json:"status"`
		Note   string `json:"note"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(400, ErrorResponse(serializer.NewError(serializer.CodeParamErr, "Invalid payload", err)))
		return
	}
	rec, ok := adminstore.Default().UpdateOrder(id, body.Status, body.Note)
	if !ok {
		c.JSON(404, ErrorResponse(serializer.NewError(serializer.CodeNotFound, "Order not found", nil)))
		return
	}
	c.JSON(200, serializer.Response{Code: 0, Data: rec})
}

// AdminDeleteOrder deletes an order record.
func AdminDeleteOrder(c *gin.Context) {
	if !adminstore.Default().DeleteOrder(c.Param("id")) {
		c.JSON(404, ErrorResponse(serializer.NewError(serializer.CodeNotFound, "Order not found", nil)))
		return
	}
	c.JSON(200, serializer.Response{Code: 0})
}
